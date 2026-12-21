const transportConnection = require('../config/transportDb');
const { masterPool } = require('../config/database');
const { sendNotificationToUser } = require('../controllers/pushController');
const RouteModelInfo = require('../MongoDb-Transport/Route');
const TransportRequest = require('../MongoDb-Transport/TransportRequest');

// Reuse existing models if already compiled on transportConnection
const Route = transportConnection.models.Route || transportConnection.model('Route', RouteModelInfo.schema);

const GPS_ALL_BUSES_URL = 'https://transport.pydah.edu.in/api/gps/live-location';
const POLL_INTERVAL_MS = 30 * 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;

let pollTimer = null;
let isPolling = false;
let cacheLoadedAt = 0;
let cachedRoutesById = new Map();
let cachedPasses = [];
let cachedStudentIdsByAdm = new Map();
let cachedCampusDest = { name: 'PYDAH COLLEGE', latitude: 16.839036, longitude: 82.225011 };

// In-memory per-trip deduplication (keyed by `${date}_${period}_${type}_${admissionNumber}`)
const sentAlerts = new Set();
let sentAlertsDate = '';

const haversineKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * (Math.PI / 180)) *
            Math.cos(lat2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const getISTParts = () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value || '00';
    return {
        dateStr: `${get('year')}-${get('month')}-${get('day')}`,
        hour: parseInt(get('hour'), 10),
        minute: parseInt(get('minute'), 10),
    };
};

const normalizePlate = (val) => String(val || '').replace(/[^a-z0-9]/gi, '').toLowerCase();

const computeBusProgress = (stages, busLat, busLng, isMoving) => {
    if (!Array.isArray(stages) || stages.length < 2) return null;
    if (!Number.isFinite(busLat) || !Number.isFinite(busLng) || (busLat === 0 && busLng === 0)) {
        return null;
    }

    let nearestIdx = 0;
    let nearestDist = Infinity;
    const dists = stages.map((s, idx) => {
        const d = haversineKm(busLat, busLng, Number(s.latitude), Number(s.longitude));
        if (d < nearestDist) {
            nearestDist = d;
            nearestIdx = idx;
        }
        return d;
    });

    if (!isMoving && nearestIdx === 0 && nearestDist <= 2.5) {
        return { atStageIndex: nearestIdx <= 0.15 ? 0 : null, inTransitAfterIdx: null, reachedIdx: -1 };
    }
    if (nearestDist <= 0.25) {
        return { atStageIndex: nearestIdx, inTransitAfterIdx: null, reachedIdx: nearestIdx };
    }

    let bestSegIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < stages.length - 1; i++) {
        const aLat = Number(stages[i].latitude);
        const aLng = Number(stages[i].longitude);
        const bLat = Number(stages[i + 1].latitude);
        const bLng = Number(stages[i + 1].longitude);
        const abLat = bLat - aLat;
        const abLng = bLng - aLng;
        const abLenSq = abLat * abLat + abLng * abLng;
        const t =
            abLenSq > 1e-12
                ? Math.max(0, Math.min(1, ((busLat - aLat) * abLat + (busLng - aLng) * abLng) / abLenSq))
                : 0;
        const projLat = aLat + t * abLat;
        const projLng = aLng + t * abLng;
        const perpDistKm = haversineKm(busLat, busLng, projLat, projLng);
        const score = perpDistKm + (t <= 0.01 || t >= 0.99 ? 0.5 : 0);
        if (score < bestScore - 1e-4 || (Math.abs(score - bestScore) <= 1e-4 && i > bestSegIdx)) {
            bestScore = score;
            bestSegIdx = i;
        }
    }

    const segLen = haversineKm(
        Number(stages[bestSegIdx].latitude),
        Number(stages[bestSegIdx].longitude),
        Number(stages[bestSegIdx + 1].latitude),
        Number(stages[bestSegIdx + 1].longitude)
    );
    const detour = dists[bestSegIdx] + dists[bestSegIdx + 1] - segLen;
    if (!isMoving && nearestDist > 2.5 && detour > 2.5) {
        return { atStageIndex: null, inTransitAfterIdx: null, reachedIdx: -1 };
    }

    return { atStageIndex: null, inTransitAfterIdx: bestSegIdx, reachedIdx: bestSegIdx };
};

const computeRouteDistanceKm = (stages, busLat, busLng, reachedIdx, targetIdx) => {
    if (!Array.isArray(stages) || targetIdx < 0 || targetIdx >= stages.length) return 0;
    const startIdx = Math.max(0, reachedIdx + 1);
    if (targetIdx < startIdx) return 0;
    let totalKm = haversineKm(busLat, busLng, Number(stages[startIdx].latitude), Number(stages[startIdx].longitude));
    const expectedIncreasing =
        Number(stages[stages.length - 1]?.distanceFromStart || 0) >= Number(stages[0]?.distanceFromStart || 0);
    for (let k = startIdx; k < targetIdx; k++) {
        const sA = stages[k];
        const sB = stages[k + 1];
        const dA = Number(sA?.distanceFromStart);
        const dB = Number(sB?.distanceFromStart);
        const validOrder = expectedIncreasing ? dB > dA : dB < dA;
        if (Number.isFinite(dA) && Number.isFinite(dB) && validOrder && (dA > 0 || dB > 0)) {
            totalKm += Math.abs(dB - dA);
        } else {
            totalKm += haversineKm(Number(sA.latitude), Number(sA.longitude), Number(sB.latitude), Number(sB.longitude)) * 1.2;
        }
    }
    return totalKm;
};

const refreshTransportCache = async () => {
    if (transportConnection.readyState !== 1) return false;

    const [routes, passes] = await Promise.all([
        Route.find({}).lean(),
        TransportRequest.find({
            status: { $in: ['approved', 'active', 'Active'] },
            cancelled_at: { $in: [null, undefined, ''] },
        }).lean(),
    ]);

    const routesMap = new Map();
    for (const r of routes) {
        if (!r?.routeId || !Array.isArray(r.stages)) continue;
        const stages = r.stages
            .map((s) => ({
                stageName: s.stageName,
                distanceFromStart: s.distanceFromStart,
                latitude: s.latitude != null ? Number(s.latitude) : Number(s.coordinates?.latitude),
                longitude: s.longitude != null ? Number(s.longitude) : Number(s.coordinates?.longitude),
            }))
            .filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && s.latitude !== 0);

        if (stages.length > 0) {
            const hasCampus = stages.some(
                (s) =>
                    (s.stageName || '').toUpperCase().includes('PYDAH') ||
                    haversineKm(s.latitude, s.longitude, cachedCampusDest.latitude, cachedCampusDest.longitude) <= 0.35
            );
            if (!hasCampus) {
                stages.push({
                    stageName: cachedCampusDest.name,
                    distanceFromStart: r.totalDistance || null,
                    latitude: cachedCampusDest.latitude,
                    longitude: cachedCampusDest.longitude,
                });
            }
        }
        routesMap.set(String(r.routeId).trim(), {
            routeId: r.routeId,
            routeName: r.routeName,
            stages,
        });
    }

    const activePasses = passes.filter(
        (p) =>
            p.not_interested !== true &&
            p.not_interested !== 'true' &&
            p.not_interested !== 1 &&
            p.admission_number &&
            p.route_id
    );

    const admNumbers = Array.from(
        new Set(activePasses.map((p) => String(p.admission_number).trim()).filter(Boolean))
    );
    const studentMap = new Map();
    if (admNumbers.length > 0) {
        const [rows] = await masterPool.query(
            'SELECT id, admission_number FROM students WHERE admission_number IN (?)',
            [admNumbers]
        );
        for (const row of rows) {
            studentMap.set(String(row.admission_number).trim(), row.id);
        }
    }

    cachedRoutesById = routesMap;
    cachedPasses = activePasses;
    cachedStudentIdsByAdm = studentMap;
    cacheLoadedAt = Date.now();
    return true;
};

const runTransportGpsAlertCheck = async () => {
    if (isPolling) return;
    isPolling = true;

    try {
        const { dateStr, hour, minute } = getISTParts();
        const totalMin = hour * 60 + minute;
        const inMorningWindow = totalMin >= 5 * 60 + 30 && totalMin <= 11 * 60;
        const inEveningWindow = totalMin >= 14 * 60 && totalMin <= 20 * 60 + 30;
        if (!inMorningWindow && !inEveningWindow && process.env.TRANSPORT_GPS_ALERT_ALWAYS !== 'true') {
            return;
        }

        if (sentAlertsDate !== dateStr) {
            sentAlerts.clear();
            sentAlertsDate = dateStr;
        }

        if (Date.now() - cacheLoadedAt > CACHE_TTL_MS || cachedPasses.length === 0) {
            const ok = await refreshTransportCache();
            if (!ok || cachedPasses.length === 0) return;
        }

        const resp = await fetch(GPS_ALL_BUSES_URL, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) return;
        const json = await resp.json();
        const vehicles = Array.isArray(json?.data) ? json.data : [];
        if (vehicles.length === 0) return;

        // Index live vehicles by normalized plate and by routeId
        const byPlate = new Map();
        const byRoute = new Map();
        for (const v of vehicles) {
            const loc = v?.location;
            if (!loc || !Number.isFinite(Number(loc.latitude)) || !Number.isFinite(Number(loc.longitude))) continue;
            if (v.busNumber) byPlate.set(normalizePlate(v.busNumber), v);
            if (v.plateKey) byPlate.set(normalizePlate(v.plateKey), v);
            if (v.routeId) byRoute.set(String(v.routeId).trim(), v);
        }

        const isEvening = hour >= 14;
        const periodKey = hour < 12 ? 'am' : 'pm';

        for (const pass of cachedPasses) {
            const adm = String(pass.admission_number).trim();
            const studentId = cachedStudentIdsByAdm.get(adm);
            if (!studentId) continue;

            const route = cachedRoutesById.get(String(pass.route_id).trim());
            if (!route || !route.stages || route.stages.length < 2) continue;

            const vehicle =
                (pass.bus_id && byPlate.get(normalizePlate(pass.bus_id))) ||
                byRoute.get(String(pass.route_id).trim());
            if (!vehicle) continue;

            const busLat = Number(vehicle.location.latitude);
            const busLng = Number(vehicle.location.longitude);
            const speed = Number(vehicle.location.speed || 0);
            const isMoving = String(vehicle.location.status || '').toLowerCase() === 'moving' || speed > 0;
            if (!isMoving) continue;

            const orderedStages = isEvening ? [...route.stages].reverse() : route.stages;
            const targetName = String(pass.stage_name || '').trim().toLowerCase();
            if (!targetName) continue;
            const targetIdx = orderedStages.findIndex(
                (s) => s.stageName && s.stageName.trim().toLowerCase() === targetName
            );
            if (targetIdx < 0) continue;

            const progress = computeBusProgress(orderedStages, busLat, busLng, isMoving);
            if (!progress) continue;

            const busLabel = pass.route_name || route.routeName || `Route ${pass.route_id}`;
            const stopName = orderedStages[targetIdx].stageName || pass.stage_name;

            // 1. Notify when bus leaves the stop immediately before the student's boarding stop
            const prevStopIdx = targetIdx - 1;
            if (prevStopIdx >= 0 && progress.inTransitAfterIdx === prevStopIdx) {
                const prevKey = `${dateStr}_${periodKey}_prev_${adm}`;
                if (!sentAlerts.has(prevKey)) {
                    sentAlerts.add(prevKey);
                    const prevStopName = orderedStages[prevStopIdx].stageName || 'the previous stop';
                    sendNotificationToUser(studentId, {
                        title: `${busLabel} left ${prevStopName}`,
                        body: `Your bus has departed ${prevStopName} and is heading to ${stopName}. Please get ready at your stop.`,
                        data: { url: '/student-module/transport', type: 'transport' },
                    }).catch(() => {});
                }
            }

            // 2. Notify when bus is <= 5 minutes away from student's boarding stop
            if (progress.reachedIdx < targetIdx) {
                const distKm = computeRouteDistanceKm(orderedStages, busLat, busLng, progress.reachedIdx, targetIdx);
                const effSpeed = speed >= 5 ? speed : 30;
                const etaMinutes = Math.max(1, Math.round((distKm / effSpeed) * 60));
                if (etaMinutes <= 5) {
                    const etaKey = `${dateStr}_${periodKey}_eta5_${adm}`;
                    if (!sentAlerts.has(etaKey)) {
                        sentAlerts.add(etaKey);
                        sendNotificationToUser(studentId, {
                            title:
                                etaMinutes <= 1
                                    ? `${busLabel} is arriving at ${stopName}!`
                                    : `${busLabel} is ${etaMinutes} min away`,
                            body: `Your bus is about ${etaMinutes} min from ${stopName}. Please be ready at your stop.`,
                            data: { url: '/student-module/transport', type: 'transport' },
                        }).catch(() => {});
                    }
                }
            }
        }
    } catch (err) {
        console.warn('[TransportGPSAlerts] Poll notice:', err?.message || err);
    } finally {
        isPolling = false;
    }
};

const startTransportGpsMonitor = () => {
    if (pollTimer) return;
    pollTimer = setInterval(runTransportGpsAlertCheck, POLL_INTERVAL_MS);
    setTimeout(runTransportGpsAlertCheck, 15000);
    console.log('🚌 Background Transport GPS alert monitor started (30s interval)');
};

module.exports = {
    startTransportGpsMonitor,
    runTransportGpsAlertCheck,
};
