import React, { useEffect, useState, useMemo, useRef } from 'react';
import transportService from '../../services/transportService';
import useAuthStore from '../../store/authStore';
import { toast } from 'react-hot-toast';
import { SkeletonBox } from '../../components/SkeletonLoader';
import {
    Bus,
    MapPin,
    Phone,
    User,
    AlertCircle,
    Building2,
    Clock,
    Crosshair,
    ChevronRight,
    X,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

const customMapStyles = `
  .clean-leaflet-marker {
    background: transparent !important;
    border: none !important;
  }
  .leaflet-popup-content-wrapper {
    border-radius: 12px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.15);
    border: 1px solid #e2e8f0;
    padding: 4px;
  }
  .leaflet-popup-content {
    margin: 8px 10px;
    font-size: 12px;
    line-height: 1.4;
    color: #0f172a;
  }
  @keyframes busPing {
    0% { transform: scale(1); opacity: 0.8; }
    100% { transform: scale(2.2); opacity: 0; }
  }
  @keyframes stopPulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(1.1); }
  }
`;

// Scheduled Commencement & Terminus Timing Constants
const MORNING_ORIGIN_START_TIME = '07:00 AM';
const EVENING_CAMPUS_START_TIME = '04:30 PM';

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

const haversineMeters = (a, b) => haversineKm(a[0], a[1], b[0], b[1]) * 1000;

const calcBearing = (a, b) => {
    const lat1 = (a[0] * Math.PI) / 180;
    const lat2 = (b[0] * Math.PI) / 180;
    const dLng = ((b[1] - a[1]) * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x =
        Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const brng = (Math.atan2(y, x) * 180) / Math.PI;
    return (brng + 360) % 360;
};

const projectOntoRoute = (pt, routePoints, minSegIdx = 0, maxSegIdx = null) => {
    if (!Array.isArray(routePoints) || routePoints.length < 2) return null;
    const start = Math.max(0, minSegIdx);
    const end = maxSegIdx != null ? Math.min(routePoints.length - 2, maxSegIdx) : routePoints.length - 2;
    let best = null;
    for (let i = start; i <= end; i++) {
        const p1 = routePoints[i];
        const p2 = routePoints[i + 1];
        const dx = p2[0] - p1[0];
        const dy = p2[1] - p1[1];
        const lenSq = dx * dx + dy * dy;
        let t = lenSq > 0 ? ((pt[0] - p1[0]) * dx + (pt[1] - p1[1]) * dy) / lenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const proj = [p1[0] + t * dx, p1[1] + t * dy];
        const dist = haversineMeters(pt, proj);
        if (!best || dist < best.dist) {
            best = { segIdx: i, t, point: proj, dist };
        }
    }
    return best;
};

const buildPathWaypoints = (fromPos, toPos, routePoints) => {
    const directDist = haversineMeters(fromPos, toPos);
    if (Array.isArray(routePoints) && routePoints.length >= 2) {
        const fromProj = projectOntoRoute(fromPos, routePoints);
        const toProj = projectOntoRoute(toPos, routePoints);
        if (
            fromProj &&
            toProj &&
            fromProj.dist < 80 &&
            toProj.dist < 80 &&
            Math.abs(toProj.segIdx - fromProj.segIdx) <= 25
        ) {
            const waypoints = [fromProj.point];
            if (toProj.segIdx > fromProj.segIdx) {
                for (let k = fromProj.segIdx + 1; k <= toProj.segIdx; k++) {
                    waypoints.push(routePoints[k]);
                }
            } else if (toProj.segIdx < fromProj.segIdx) {
                for (let k = fromProj.segIdx; k >= toProj.segIdx + 1; k--) {
                    waypoints.push(routePoints[k]);
                }
            }
            waypoints.push(toProj.point);
            let pathDist = 0;
            for (let i = 0; i < waypoints.length - 1; i++) {
                pathDist += haversineMeters(waypoints[i], waypoints[i + 1]);
            }
            // Reject looping polyline detours that exceed the real GPS travel distance
            if (pathDist <= Math.max(directDist * 2.0, directDist + 80)) {
                return { waypoints, snappedToRoad: true, targetSnapped: toProj.point };
            }
        }
    }
    return { waypoints: [fromPos, toPos], snappedToRoad: false, targetSnapped: toPos };
};

const buildRemainingPathToEnd = (curPos, orderedRoutePoints, travelDir = 1) => {
    if (!curPos || !Array.isArray(orderedRoutePoints) || orderedRoutePoints.length < 2) return [];
    const proj = projectOntoRoute(curPos, orderedRoutePoints);
    if (!proj || proj.dist > 2500) return [];
    const remaining =
        travelDir < 0
            ? orderedRoutePoints.slice(0, proj.segIdx + 1).reverse()
            : orderedRoutePoints.slice(proj.segIdx + 1);
    if (remaining.length === 0) return [];
    const last = remaining[remaining.length - 1];
    if (haversineMeters(curPos, last) < 15) return [];
    return [curPos, ...remaining];
};

const advanceAlongRoute = (curPos, orderedRoutePoints, metersToAdvance) => {
    if (!curPos || !Array.isArray(orderedRoutePoints) || orderedRoutePoints.length < 2 || metersToAdvance <= 0) {
        return null;
    }
    const proj = projectOntoRoute(curPos, orderedRoutePoints);
    if (!proj || proj.dist > 600) return null;
    let remainingMeters = metersToAdvance;
    let prev = proj.point;
    for (let i = proj.segIdx + 1; i < orderedRoutePoints.length; i++) {
        const next = orderedRoutePoints[i];
        const segDist = haversineMeters(prev, next);
        if (segDist >= remainingMeters) {
            const t = segDist > 0 ? remainingMeters / segDist : 0;
            return [prev[0] + (next[0] - prev[0]) * t, prev[1] + (next[1] - prev[1]) * t];
        }
        remainingMeters -= segDist;
        prev = next;
    }
    return orderedRoutePoints[orderedRoutePoints.length - 1];
};

const lerpAngle = (fromDeg, toDeg, t) => {
    const diff = ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
    return (fromDeg + diff * t + 360) % 360;
};

const computeBusRouteProgress = (stages, liveLocation, isMoving = true, routePolyline = null) => {
    if (!Array.isArray(stages) || stages.length === 0) {
        return { hasGps: false, atStageIndex: null, inTransitAfterIdx: null, reachedIdx: -1, progressPct: 0, statusText: '' };
    }
    const busLat = Number(liveLocation?.latitude);
    const busLng = Number(liveLocation?.longitude);
    if (!Number.isFinite(busLat) || !Number.isFinite(busLng) || (busLat === 0 && busLng === 0)) {
        return { hasGps: false, atStageIndex: null, inTransitAfterIdx: null, reachedIdx: -1, progressPct: 0, statusText: '' };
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

    // Bus parked at the starting stage / campus before trip begins
    if (!isMoving && nearestIdx === 0 && nearestDist <= 2.5) {
        return {
            hasGps: true,
            atStageIndex: nearestDist <= 0.15 ? 0 : null,
            inTransitAfterIdx: null,
            reachedIdx: -1,
            nearestDistKm: nearestDist,
            progressPct: 0,
            statusText: `At ${stages[0].stageName} · Not started`,
        };
    }

    if (nearestDist <= 0.25) {
        return {
            hasGps: true,
            atStageIndex: nearestIdx,
            inTransitAfterIdx: null,
            reachedIdx: nearestIdx,
            nearestDistKm: nearestDist,
            progressPct: stages.length > 1 ? (nearestIdx / (stages.length - 1)) * 100 : 100,
            statusText: `At ${stages[nearestIdx].stageName}`,
        };
    }

    if (stages.length === 1) {
        return {
            hasGps: true,
            atStageIndex: 0,
            inTransitAfterIdx: null,
            reachedIdx: isMoving ? 0 : -1,
            nearestDistKm: nearestDist,
            progressPct: isMoving ? 100 : 0,
            statusText: `Near ${stages[0].stageName}`,
        };
    }

    // Score every segment by perpendicular distance to segment line (favoring interior 0.01 < t < 0.99 over clamped endpoints)
    let bestSegIdx = 0;
    let bestScore = Infinity;
    let bestT = 0;
    let bestDetour = Infinity;
    let bestSegLenKm = 0;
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
        const segLen = haversineKm(aLat, aLng, bLat, bLng);
        const detour = dists[i] + dists[i + 1] - segLen;
        const score = perpDistKm + (t <= 0.01 || t >= 0.99 ? 0.5 : 0);
        if (score < bestScore - 1e-4 || (Math.abs(score - bestScore) <= 1e-4 && i > bestSegIdx)) {
            bestScore = score;
            bestSegIdx = i;
            bestT = t;
            bestDetour = detour;
            bestSegLenKm = segLen;
        }
    }

    // Only treat as waiting off-route when stationary far from all stages and segments
    if (!isMoving && nearestDist > 2.5 && bestDetour > 2.5) {
        return {
            hasGps: true,
            atStageIndex: null,
            inTransitAfterIdx: null,
            reachedIdx: -1,
            nearestDistKm: nearestDist,
            progressPct: 0,
            statusText: 'Waiting to start route',
        };
    }

    // Prefer road-snapped polyline arc-length progress when available and consistent with direct segment length
    if (Array.isArray(routePolyline) && routePolyline.length >= 2) {
        const cumDists = [0];
        for (let i = 0; i < routePolyline.length - 1; i++) {
            cumDists.push(cumDists[i] + haversineMeters(routePolyline[i], routePolyline[i + 1]));
        }
        const stageProjList = [];
        let searchMinIdx = 0;
        for (let k = 0; k < stages.length; k++) {
            const sp = projectOntoRoute(
                [Number(stages[k].latitude), Number(stages[k].longitude)],
                routePolyline,
                searchMinIdx
            );
            if (sp) {
                const segMeters = haversineMeters(routePolyline[sp.segIdx], routePolyline[sp.segIdx + 1]);
                const cum = cumDists[sp.segIdx] + sp.t * segMeters;
                stageProjList.push({ segIdx: sp.segIdx, cum });
                searchMinIdx = sp.segIdx;
            } else {
                const prev = stageProjList[stageProjList.length - 1] || { segIdx: 0, cum: 0 };
                stageProjList.push(prev);
            }
        }
        const segStart = stageProjList[bestSegIdx];
        const segEnd = stageProjList[bestSegIdx + 1];
        const polySpanMeters = segStart && segEnd ? segEnd.cum - segStart.cum : 0;
        if (
            polySpanMeters > 10 &&
            (bestSegLenKm <= 0.1 || polySpanMeters <= bestSegLenKm * 2500)
        ) {
            const localProj = projectOntoRoute(
                [busLat, busLng],
                routePolyline,
                segStart.segIdx,
                Math.max(segStart.segIdx, segEnd.segIdx)
            );
            if (localProj && localProj.dist <= 2500) {
                const segMeters = haversineMeters(routePolyline[localProj.segIdx], routePolyline[localProj.segIdx + 1]);
                const busCum = cumDists[localProj.segIdx] + localProj.t * segMeters;
                const polyT = Math.max(0, Math.min(1, (busCum - segStart.cum) / polySpanMeters));
                const polyPct = Math.max(0, Math.min(100, ((bestSegIdx + polyT) / (stages.length - 1)) * 100));
                return {
                    hasGps: true,
                    atStageIndex: null,
                    inTransitAfterIdx: bestSegIdx,
                    reachedIdx: bestSegIdx,
                    nearestDistKm: nearestDist,
                    progressPct: polyPct,
                    segProgressPct: Math.max(0, Math.min(100, polyT * 100)),
                    statusText: `Between ${stages[bestSegIdx].stageName} → ${stages[bestSegIdx + 1].stageName}`,
                };
            }
        }
    }

    const progressPct = Math.max(0, Math.min(100, ((bestSegIdx + bestT) / (stages.length - 1)) * 100));

    return {
        hasGps: true,
        atStageIndex: null,
        inTransitAfterIdx: bestSegIdx,
        reachedIdx: bestSegIdx,
        nearestDistKm: nearestDist,
        progressPct,
        segProgressPct: Math.max(0, Math.min(100, bestT * 100)),
        statusText: `Between ${stages[bestSegIdx].stageName} → ${stages[bestSegIdx + 1].stageName}`,
    };
};

const computeRouteDistanceKm = (stages, busLat, busLng, reachedIdx, targetIdx) => {
    if (!Array.isArray(stages) || targetIdx < 0 || targetIdx >= stages.length) return 0;
    const startIdx = Math.max(0, reachedIdx + 1);
    if (targetIdx < startIdx) return 0;

    const firstStage = stages[startIdx];
    let totalKm = haversineKm(busLat, busLng, Number(firstStage.latitude), Number(firstStage.longitude));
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

const addMinutesToTimeStr = (baseTimeStr, minutesToAdd) => {
    try {
        const parts = baseTimeStr.split(' ');
        const [hStr, mStr] = parts[0].split(':');
        let h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        const isPM = parts[1] === 'PM';
        if (isPM && h < 12) h += 12;
        if (!isPM && h === 12) h = 0;

        const totalMinutes = h * 60 + m + Math.round(minutesToAdd);
        const resH = Math.floor(totalMinutes / 60) % 24;
        const resM = totalMinutes % 60;
        const resAmpm = resH >= 12 ? 'PM' : 'AM';
        const formattedH = resH % 12 || 12;
        const formattedM = resM < 10 ? `0${resM}` : resM;
        return `${formattedH}:${formattedM} ${resAmpm}`;
    } catch {
        return baseTimeStr;
    }
};

function createBusDivIcon(heading, isMoving) {
    return L.divIcon({
        className: 'clean-leaflet-marker',
        html: `
            <div style="position:relative;width:50px;height:50px;display:flex;align-items:center;justify-content:center;">
                ${isMoving ? '<div style="position:absolute;inset:0;border-radius:50%;background:#10B981;opacity:0.35;animation:busPing 1.5s cubic-bezier(0,0,0.2,1) infinite;"></div>' : ''}
                <div style="position:relative;width:36px;height:36px;border-radius:18px;background:${isMoving ? '#059669' : '#2563EB'};color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.3);border:2.5px solid #fff;font-size:17px;">
                    🚌
                </div>
            </div>
        `,
        iconSize: [50, 50],
        iconAnchor: [25, 25],
    });
}

// Smoothly animated Bus Marker strictly snapped to roads (pre-fetched OSRM route or live OSRM road snap)
function AnimatedBusMarker({ position, speed, isMoving, heading, routePoints, isRoadGeometry, followBus, onAnimatedPosition }) {
    const map = useMap();
    const markerRef = useRef(null);
    const currentPosRef = useRef(position);
    const currentMovingRef = useRef(isMoving);
    const currentHeadingRef = useRef(heading || 0);
    const animFrameRef = useRef(null);
    const lastNotifyRef = useRef(0);
    const lastGpsTimeRef = useRef(performance.now());
    const followBusRef = useRef(followBus);
    const routePointsRef = useRef(routePoints);
    const isRoadGeomRef = useRef(isRoadGeometry);
    const reqSeqRef = useRef(0);
    const forceSnapRef = useRef(false);

    useEffect(() => {
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                forceSnapRef.current = true;
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);
        return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, []);

    useEffect(() => {
        followBusRef.current = followBus;
    }, [followBus]);

    useEffect(() => {
        routePointsRef.current = routePoints;
        isRoadGeomRef.current = isRoadGeometry;
    }, [routePoints, isRoadGeometry]);

    useEffect(() => {
        if (!position || !position[0] || !position[1]) return;

        if (!markerRef.current) {
            let initPos = position;
            if (isRoadGeomRef.current && Array.isArray(routePointsRef.current) && routePointsRef.current.length >= 2) {
                const initProj = projectOntoRoute(position, routePointsRef.current);
                if (initProj && initProj.dist < 80) {
                    initPos = initProj.point;
                }
            }
            currentPosRef.current = initPos;
            currentMovingRef.current = isMoving;
            currentHeadingRef.current = heading || 0;
            markerRef.current = L.marker(initPos, {
                icon: createBusDivIcon(heading || 0, isMoving),
                zIndexOffset: 1000,
            }).addTo(map);
            onAnimatedPosition?.(initPos);

            // If point is outside loaded road geometry, snap initial marker position onto nearest road (within 80m)
            if (initPos === position) {
                const mySeq = ++reqSeqRef.current;
                fetch(`https://router.project-osrm.org/nearest/v1/driving/${position[1]},${position[0]}?number=1`)
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                        if (mySeq !== reqSeqRef.current || !markerRef.current) return;
                        const loc = data?.waypoints?.[0]?.location;
                        if (Array.isArray(loc) && loc.length === 2) {
                            const snapped = [loc[1], loc[0]];
                            if (haversineMeters(position, snapped) <= 80) {
                                currentPosRef.current = snapped;
                                markerRef.current.setLatLng(snapped);
                                onAnimatedPosition?.(snapped);
                                if (followBusRef.current) map.setView(snapped, map.getZoom(), { animate: false });
                            }
                        }
                    })
                    .catch(() => {});
            }
            return;
        }

        if (currentMovingRef.current !== isMoving) {
            currentMovingRef.current = isMoving;
            markerRef.current.setIcon(createBusDivIcon(heading || currentHeadingRef.current, isMoving));
        }

        if (animFrameRef.current) {
            cancelAnimationFrame(animFrameRef.current);
            animFrameRef.current = null;
        }

        const nowTs = performance.now();
        const pollDelta = Math.max(2000, Math.min(8000, nowTs - lastGpsTimeRef.current || 3000));
        lastGpsTimeRef.current = nowTs;

        const activeRoute = isRoadGeomRef.current ? (routePointsRef.current || []) : [];
        const fromPos = currentPosRef.current || position;
        const speedMps = speed > 0 ? Math.max(1.5, (speed * 0.5 * 1000) / 3600) : 4;
        const mySeq = ++reqSeqRef.current;
        let cancelled = false;

        const shouldForceSnap = forceSnapRef.current;
        if (shouldForceSnap) forceSnapRef.current = false;

        const runRoadAnimation = (waypoints, targetPos) => {
            if (cancelled || mySeq !== reqSeqRef.current || !markerRef.current) return;

            const segDists = [];
            let totalDist = 0;
            for (let i = 0; i < waypoints.length - 1; i++) {
                const d = haversineMeters(waypoints[i], waypoints[i + 1]);
                segDists.push(d);
                totalDist += d;
            }

            if (shouldForceSnap || totalDist < 1.5 || totalDist > 350) {
                currentPosRef.current = targetPos;
                currentHeadingRef.current = heading || currentHeadingRef.current;
                markerRef.current.setLatLng(targetPos);
                onAnimatedPosition?.(targetPos);
                if (followBusRef.current) map.setView(targetPos, map.getZoom(), { animate: false });
                return;
            }

            // Half-speed duration (never shorter than pollDelta) so bus glides smoothly without stopping
            const speedDuration = (totalDist / speedMps) * 1000;
            const durationMs = Math.max(pollDelta * 1.15, Math.min(15000, speedDuration));
            const startTime = performance.now();

            const step = (now) => {
                if (cancelled || mySeq !== reqSeqRef.current) return;
                const elapsed = now - startTime;
                const tGlobal = Math.min(1, elapsed / durationMs);
                const targetDist = tGlobal * totalDist;

                let acc = 0;
                let segIdx = 0;
                while (segIdx < segDists.length - 1 && acc + segDists[segIdx] < targetDist) {
                    acc += segDists[segIdx];
                    segIdx++;
                }

                const segLen = segDists[segIdx] || 1;
                const segT = Math.max(0, Math.min(1, (targetDist - acc) / segLen));
                const pA = waypoints[segIdx];
                const pB = waypoints[segIdx + 1];
                const curLat = pA[0] + (pB[0] - pA[0]) * segT;
                const curLng = pA[1] + (pB[1] - pA[1]) * segT;
                const curPos = [curLat, curLng];
                currentPosRef.current = curPos;

                const targetBearing = heading && heading > 0 ? heading : calcBearing(pA, pB);
                const smoothBearing = lerpAngle(currentHeadingRef.current, targetBearing, 0.25);
                currentHeadingRef.current = smoothBearing;

                markerRef.current?.setLatLng(curPos);

                if (onAnimatedPosition && (now - lastNotifyRef.current >= 90 || tGlobal >= 1)) {
                    lastNotifyRef.current = now;
                    onAnimatedPosition(curPos);
                }

                // Keep the bus centered in the middle of the map as it moves
                if (followBusRef.current) {
                    map.setView(curPos, map.getZoom(), { animate: false });
                }

                if (tGlobal < 1) {
                    animFrameRef.current = requestAnimationFrame(step);
                } else {
                    animFrameRef.current = null;
                }
            };

            animFrameRef.current = requestAnimationFrame(step);
        };

        const built = buildPathWaypoints(fromPos, position, activeRoute);
        if (built.snappedToRoad) {
            runRoadAnimation(built.waypoints, built.targetSnapped);
        } else {
            // Follow real GPS points with road snap (rejecting OSRM highway U-turn loops that deviate from GPS path)
            const directDist = haversineMeters(fromPos, position);
            if (directDist < 1.5) {
                fetch(`https://router.project-osrm.org/nearest/v1/driving/${position[1]},${position[0]}?number=1`)
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                        const loc = data?.waypoints?.[0]?.location;
                        const candidate = Array.isArray(loc) && loc.length === 2 ? [loc[1], loc[0]] : position;
                        const snapped = haversineMeters(position, candidate) <= 80 ? candidate : position;
                        runRoadAnimation([snapped], snapped);
                    })
                    .catch(() => runRoadAnimation([position], position));
            } else {
                fetch(
                    `https://router.project-osrm.org/route/v1/driving/${fromPos[1]},${fromPos[0]};${position[1]},${position[0]}?overview=full&geometries=geojson`
                )
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                        const coords = data?.routes?.[0]?.geometry?.coordinates;
                        if (Array.isArray(coords) && coords.length >= 2) {
                            const roadPts = coords.map((c) => [c[1], c[0]]);
                            let roadDist = 0;
                            for (let i = 0; i < roadPts.length - 1; i++) {
                                roadDist += haversineMeters(roadPts[i], roadPts[i + 1]);
                            }
                            const endSnapDist = haversineMeters(position, roadPts[roadPts.length - 1]);
                            if (roadDist <= Math.max(directDist * 2.2, directDist + 120) && endSnapDist <= 80) {
                                runRoadAnimation(roadPts, roadPts[roadPts.length - 1]);
                                return;
                            }
                        }
                        runRoadAnimation([fromPos, position], position);
                    })
                    .catch(() => runRoadAnimation([fromPos, position], position));
            }
        }

        return () => {
            cancelled = true;
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
                animFrameRef.current = null;
            }
        };
    }, [position, speed, isMoving, heading, map]);

    useEffect(() => {
        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
            if (markerRef.current) {
                markerRef.current.remove();
                markerRef.current = null;
            }
        };
    }, []);

    return null;
}

// Helper component for map programmatic view adjustments & responsive resize handling
function MapViewController({ targetCoords, zoom, bounds, triggerKey, onUserInteract }) {
    const map = useMap();
    const programmaticRef = useRef(false);

    useEffect(() => {
        if (triggerKey === 0) return;
        programmaticRef.current = true;
        if (bounds && bounds.length > 1) {
            map.fitBounds(bounds, { padding: [35, 35], maxZoom: 16 });
        } else if (targetCoords && targetCoords[0] && targetCoords[1]) {
            map.flyTo(targetCoords, zoom || 16, { animate: true });
        }
        const timer = setTimeout(() => {
            programmaticRef.current = false;
        }, 600);
        return () => clearTimeout(timer);
    }, [triggerKey, bounds, map]);

    useEffect(() => {
        const handleUserMove = () => {
            if (!programmaticRef.current && onUserInteract) {
                onUserInteract();
            }
        };
        const container = map.getContainer();
        map.on('dragstart', handleUserMove);
        container?.addEventListener('wheel', handleUserMove, { passive: true });
        return () => {
            map.off('dragstart', handleUserMove);
            container?.removeEventListener('wheel', handleUserMove);
        };
    }, [map, onUserInteract]);

    useEffect(() => {
        const container = map.getContainer();
        if (!container || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
        });
        ro.observe(container);
        return () => ro.disconnect();
    }, [map]);

    return null;
}

const Transport = () => {
    const { user } = useAuthStore();
    const [transportData, setTransportData] = useState(null);
    const [liveBusData, setLiveBusData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [mapFocus, setMapFocus] = useState('bus'); // 'bus' | 'stop' | 'fit' | 'custom'
    const [isManualPan, setIsManualPan] = useState(false);
    const [focusTrigger, setFocusTrigger] = useState(0);
    const [customFocusCoords, setCustomFocusCoords] = useState(null);
    const [animatedBusCoords, setAnimatedBusCoords] = useState(null);
    const [isEveningTrip, setIsEveningTrip] = useState(() => new Date().getHours() >= 14);

    useEffect(() => {
        const timer = setInterval(() => {
            setIsEveningTrip(new Date().getHours() >= 14);
        }, 60000);
        return () => clearInterval(timer);
    }, []);
    const [roadGeometry, setRoadGeometry] = useState(null);
    const [showFullRouteModal, setShowFullRouteModal] = useState(false);
    const containerRef = useRef(null);
    const [viewportFoldHeight, setViewportFoldHeight] = useState(null);
    const [isDesktop, setIsDesktop] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
    );

    const activePass = transportData?.activePass;
    const hasActivePass = Boolean(transportData?.hasActivePass && activePass);
    const busIdentifier = activePass?.busId || activePass?.routeId || activePass?.busDetails?.busNumber;

    useEffect(() => {
        const updateFoldHeight = () => {
            if (typeof window === 'undefined') return;
            const desktop = window.innerWidth >= 1024;
            setIsDesktop(desktop);
            const top = containerRef.current
                ? Math.max(56, Math.round(containerRef.current.getBoundingClientRect().top))
                : 72;
            let bottomNavHeight = 0;
            if (!desktop) {
                const navEl = document.querySelector('nav.fixed');
                bottomNavHeight = navEl ? Math.round(navEl.getBoundingClientRect().height) : 64;
            }
            const bottomPad = desktop ? 24 : bottomNavHeight + 16;
            const available = Math.max(400, window.innerHeight - top - bottomPad);
            setViewportFoldHeight(available);
        };
        updateFoldHeight();
        const rafId = requestAnimationFrame(updateFoldHeight);
        window.addEventListener('resize', updateFoldHeight);
        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('resize', updateFoldHeight);
        };
    }, [loading, hasActivePass]);

    useEffect(() => {
        fetchTransportDetails();
    }, [user?.admission_number]);

    const fetchTransportDetails = async () => {
        try {
            setLoading(true);
            const res = await transportService.getMyTransportDetails(user?.admission_number);
            if (res.data && res.data.success) {
                setTransportData(res.data);
                if (res.data.liveLocation) {
                    setLiveBusData(res.data.liveLocation);
                }
            } else {
                setTransportData(null);
            }
        } catch (error) {
            console.error('Failed to load student transport details:', error);
            toast.error('Unable to fetch transport details');
        } finally {
            setLoading(false);
        }
    };

    // Poll Live GPS Location every 3 seconds
    useEffect(() => {
        if (!hasActivePass || !busIdentifier) return;

        const pollGps = async () => {
            try {
                const res = await transportService.getLiveBusLocation(busIdentifier);
                if (res.data?.success && res.data?.data) {
                    setLiveBusData(res.data.data);
                }
            } catch {
                // Keep last known telemetry
            }
        };

        pollGps();
        const interval = setInterval(pollGps, 3000);
        return () => clearInterval(interval);
    }, [hasActivePass, busIdentifier]);

    // Live GPS Telemetry
    const liveSpeed = liveBusData?.location?.speed != null ? Number(liveBusData.location.speed) : 0;
    const isMoving = liveBusData?.location?.status === 'Moving' || liveSpeed > 0;
    const ignitionActive = Boolean(liveBusData?.location?.ignition);
    const busHeading = liveBusData?.location?.heading || 0;

    // Route Stages (include campus destination when route.stages stops before campus)
    const allRouteStages = useMemo(() => {
        if (!activePass?.routeDetails?.stages || !Array.isArray(activePass.routeDetails.stages)) {
            return [];
        }
        const stages = activePass.routeDetails.stages.filter((s) => s.latitude && s.longitude);
        const dest = activePass?.routeDetails?.destination;
        const destLat = Number(dest?.latitude);
        const destLng = Number(dest?.longitude);
        if (stages.length > 0 && Number.isFinite(destLat) && Number.isFinite(destLng) && destLat !== 0) {
            const hasCampus = stages.some(
                (s) =>
                    s.isCampusDestination ||
                    (s.stageName && s.stageName.toUpperCase().includes('PYDAH')) ||
                    haversineKm(Number(s.latitude), Number(s.longitude), destLat, destLng) <= 0.35
            );
            if (!hasCampus) {
                return [
                    ...stages,
                    {
                        _id: 'campus_destination',
                        stageName: dest.name || 'Pydah College Campus',
                        latitude: destLat,
                        longitude: destLng,
                        isCampusDestination: true,
                        distanceFromStart: activePass?.routeDetails?.totalDistance || null,
                        distanceToDestination: 0,
                    },
                ];
            }
        }
        return stages;
    }, [activePass]);

    const studentStage = useMemo(() => {
        if (activePass?.stopDetails && activePass.stopDetails.latitude && activePass.stopDetails.longitude) {
            return activePass.stopDetails;
        }
        if (activePass?.stopName && allRouteStages.length > 0) {
            const target = activePass.stopName.trim().toLowerCase();
            const found = allRouteStages.find((s) => s.stageName && s.stageName.trim().toLowerCase() === target);
            if (found) return found;
        }
        return activePass?.stopDetails || null;
    }, [activePass, allRouteStages]);

    // Ordered stages for active trip direction (Morning: Origin -> Campus, Evening >= 2 PM: Campus -> Origin)
    const orderedRouteStages = useMemo(
        () => (isEveningTrip ? [...allRouteStages].reverse() : allRouteStages),
        [allRouteStages, isEveningTrip]
    );

    const studentStageIndex = useMemo(() => {
        if (!activePass?.stopName || !orderedRouteStages.length) return null;
        const target = activePass.stopName.trim().toLowerCase();
        const idx = orderedRouteStages.findIndex((s) => s.stageName && s.stageName.trim().toLowerCase() === target);
        return idx !== -1 ? idx + 1 : null;
    }, [activePass, orderedRouteStages]);

    const stopCoords = useMemo(() => {
        if (studentStage?.latitude && studentStage?.longitude) {
            return [Number(studentStage.latitude), Number(studentStage.longitude)];
        }
        if (allRouteStages.length > 0 && allRouteStages[0]?.latitude && allRouteStages[0]?.longitude) {
            return [Number(allRouteStages[0].latitude), Number(allRouteStages[0].longitude)];
        }
        return null;
    }, [studentStage, allRouteStages]);

    const busCoords = useMemo(() => {
        if (liveBusData?.location?.latitude && liveBusData?.location?.longitude) {
            return [Number(liveBusData.location.latitude), Number(liveBusData.location.longitude)];
        }
        return null;
    }, [liveBusData]);

    const campusCoords = useMemo(() => {
        if (activePass?.routeDetails?.destination?.latitude && activePass?.routeDetails?.destination?.longitude) {
            return [
                Number(activePass.routeDetails.destination.latitude),
                Number(activePass.routeDetails.destination.longitude),
            ];
        }
        const campusStage = allRouteStages.find(
            (s) => s.isCampusDestination || (s.stageName && s.stageName.toUpperCase().includes('PYDAH'))
        );
        if (campusStage?.latitude && campusStage?.longitude) {
            return [Number(campusStage.latitude), Number(campusStage.longitude)];
        }
        return [16.839036, 82.225011];
    }, [activePass, allRouteStages]);

    const originCoords = useMemo(() => {
        if (allRouteStages.length > 0 && allRouteStages[0]?.latitude && allRouteStages[0]?.longitude) {
            return [Number(allRouteStages[0].latitude), Number(allRouteStages[0].longitude)];
        }
        return null;
    }, [allRouteStages]);

    const stagePolyline = useMemo(
        () => allRouteStages.map((s) => [Number(s.latitude), Number(s.longitude)]),
        [allRouteStages]
    );

    // Silently load road-snapped route geometry via OSRM for path-following bus animation
    useEffect(() => {
        if (stagePolyline.length < 2) return;
        let cancelled = false;
        (async () => {
            try {
                const chunkSize = 20;
                let roadCoords = [];
                for (let start = 0; start < stagePolyline.length - 1; start += chunkSize - 1) {
                    const slice = stagePolyline.slice(start, start + chunkSize);
                    if (slice.length < 2) break;
                    const coordStr = slice.map((c) => `${c[1]},${c[0]}`).join(';');
                    const resp = await fetch(
                        `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
                    );
                    if (!resp.ok) throw new Error('OSRM failed');
                    const data = await resp.json();
                    if (data.code === 'Ok' && data.routes?.[0]?.geometry?.coordinates) {
                        const latLngs = data.routes[0].geometry.coordinates.map((c) => [c[1], c[0]]);
                        if (roadCoords.length > 0 && latLngs.length > 0) latLngs.shift();
                        roadCoords = roadCoords.concat(latLngs);
                    } else {
                        throw new Error('No OSRM route');
                    }
                }
                if (!cancelled && roadCoords.length >= 2) {
                    setRoadGeometry(roadCoords);
                }
            } catch {
                // Keep stagePolyline fallback silently
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [stagePolyline]);

    const activePolyline = roadGeometry && roadGeometry.length > 1 ? roadGeometry : stagePolyline;
    const orderedPolyline = useMemo(
        () => (isEveningTrip ? [...activePolyline].reverse() : activePolyline),
        [activePolyline, isEveningTrip]
    );

    const allBounds = useMemo(() => {
        const pts = [busCoords || stopCoords || campusCoords, stopCoords, campusCoords, originCoords].filter(Boolean);
        return pts.length > 1 ? pts : null;
    }, [busCoords, stopCoords, campusCoords, originCoords]);

    // Bus route progress (synced with live animated bus position & road polyline)
    const busRouteProgress = useMemo(() => {
        const progressLoc = animatedBusCoords
            ? { latitude: animatedBusCoords[0], longitude: animatedBusCoords[1] }
            : liveBusData?.location;
        return computeBusRouteProgress(orderedRouteStages, progressLoc, isMoving, orderedPolyline);
    }, [orderedRouteStages, animatedBusCoords, liveBusData, isMoving, orderedPolyline]);

    // Distance & ETA (along route stages + real live speed)
    const distanceBusToStop = useMemo(() => {
        const activePos = animatedBusCoords || busCoords;
        if (!activePos || !stopCoords) return null;
        if (studentStageIndex != null && orderedRouteStages.length > 0) {
            const targetIdx = studentStageIndex - 1;
            if (busRouteProgress.hasGps && busRouteProgress.reachedIdx >= targetIdx) {
                return '0.0';
            }
            const km = computeRouteDistanceKm(
                orderedRouteStages,
                activePos[0],
                activePos[1],
                busRouteProgress.reachedIdx,
                targetIdx
            );
            return km.toFixed(1);
        }
        return (haversineKm(activePos[0], activePos[1], stopCoords[0], stopCoords[1]) * 1.2).toFixed(1);
    }, [animatedBusCoords, busCoords, stopCoords, studentStageIndex, orderedRouteStages, busRouteProgress]);

    const etaToStop = useMemo(() => {
        if (!distanceBusToStop) return null;
        if (studentStageIndex != null && busRouteProgress.hasGps) {
            const targetIdx = studentStageIndex - 1;
            if (busRouteProgress.atStageIndex === targetIdx) {
                return { minutes: 0, formattedTime: 'Arrived' };
            }
            if (busRouteProgress.reachedIdx >= targetIdx) {
                return { minutes: 0, formattedTime: 'Already left' };
            }
        }
        const dist = parseFloat(distanceBusToStop);
        if (isNaN(dist)) return null;
        const effectiveSpeed = liveSpeed >= 5 ? liveSpeed : 30;
        const minutes = Math.max(1, Math.round((dist / effectiveSpeed) * 60));
        return {
            minutes,
            formattedTime:
                minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes} min`,
        };
    }, [distanceBusToStop, liveSpeed, studentStageIndex, busRouteProgress]);

    // Stage timing helper
    const getStageMetrics = (stage) => {
        const totalDistance =
            Number(activePass?.routeDetails?.totalDistance) ||
            (allRouteStages.length > 0 && allRouteStages[allRouteStages.length - 1]?.distanceFromStart
                ? Number(allRouteStages[allRouteStages.length - 1].distanceFromStart)
                : 0) ||
            30;
        const distFromStart = Number(stage.distanceFromStart) || 0;
        const distToCampus =
            stage.distanceToDestination != null
                ? Number(stage.distanceToDestination)
                : Math.max(0, totalDistance - distFromStart);

        const morningTravelMins = Math.round((distFromStart / 35) * 60);
        const morningScheduledTime = addMinutesToTimeStr(MORNING_ORIGIN_START_TIME, morningTravelMins);
        const eveningTravelMins = Math.round((distToCampus / 35) * 60);
        const eveningScheduledTime = addMinutesToTimeStr(EVENING_CAMPUS_START_TIME, eveningTravelMins);

        return {
            morningScheduledTime,
            eveningScheduledTime,
            distFromStart: distFromStart.toFixed(1),
            distToCampus: distToCampus.toFixed(1),
        };
    };

    // Custom Leaflet icons (matching mobile app)
    const stopIcon = useMemo(
        () =>
            L.divIcon({
                className: 'clean-leaflet-marker',
                html: `<div style="position:relative;width:42px;height:42px;display:flex;align-items:center;justify-content:center;">
                    <div style="position:absolute;inset:0;border-radius:50%;background:#10B981;opacity:0.35;animation:stopPulse 2s infinite;"></div>
                    <div style="position:relative;width:32px;height:32px;border-radius:16px;background:#059669;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(5,150,105,0.45);border:2.5px solid #fff;font-size:15px;">📍</div>
                </div>`,
                iconSize: [42, 42],
                iconAnchor: [21, 21],
            }),
        []
    );

    const campusIcon = useMemo(
        () =>
            L.divIcon({
                className: 'clean-leaflet-marker',
                html: `<div style="width:34px;height:34px;border-radius:17px;background:#7C3AED;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(124,58,237,0.4);border:2.5px solid #fff;font-size:15px;">🎓</div>`,
                iconSize: [34, 34],
                iconAnchor: [17, 17],
            }),
        []
    );

    const originIcon = useMemo(
        () =>
            L.divIcon({
                className: 'clean-leaflet-marker',
                html: `<div style="width:30px;height:30px;border-radius:15px;background:#0284C7;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(2,132,199,0.3);border:2px solid #fff;font-size:13px;">🚩</div>`,
                iconSize: [30, 30],
                iconAnchor: [15, 15],
            }),
        []
    );

    const handleMapFocus = (mode) => {
        setIsManualPan(false);
        setMapFocus(mode);
        setFocusTrigger((k) => k + 1);
    };

    const handleRecenter = () => {
        setIsManualPan(false);
        setMapFocus('bus');
        setFocusTrigger((k) => k + 1);
    };

    const handleLocateStage = (coords) => {
        setIsManualPan(true);
        setCustomFocusCoords(coords);
        setMapFocus('custom');
        setFocusTrigger((k) => k + 1);
        setShowFullRouteModal(false);
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-7 space-y-4">
                        <SkeletonBox height="h-[380px] lg:h-[440px]" className="w-full rounded-[22px]" />
                        <SkeletonBox height="h-[190px]" className="w-full rounded-[22px]" />
                    </div>
                    <div className="lg:col-span-5 space-y-4">
                        <SkeletonBox height="h-[460px]" className="w-full rounded-[22px]" />
                        <SkeletonBox height="h-[80px]" className="w-full rounded-[22px]" />
                    </div>
                </div>
            </div>
        );
    }

    const busPlateNumber =
        activePass?.busId ||
        liveBusData?.busNumber ||
        activePass?.busDetails?.busNumber ||
        'Assigned Bus';
    const routeDisplayName =
        activePass?.routeName ||
        activePass?.routeDetails?.routeName ||
        (activePass?.routeId ? `Route ${activePass.routeId}` : 'Assigned Route');
    const stopDisplayName = activePass?.stopName || studentStage?.stageName || 'Designated Stop';
    const originDisplayName = activePass?.routeDetails?.startPoint || allRouteStages[0]?.stageName || 'Route Origin';
    const destinationDisplayName = activePass?.routeDetails?.destination?.name || 'Pydah College Campus';
    const driverName = activePass?.busDetails?.driverName || activePass?.driverName || 'Designated Driver';
    const driverPhone = activePass?.busDetails?.driverPhone || activePass?.driverPhone || '';
    const attendantName = activePass?.busDetails?.attendantName;
    const requestsList = transportData?.requests || [];

    const totalStages = orderedRouteStages.length;
    const crossedCount = busRouteProgress.hasGps
        ? Math.max(0, Math.min(totalStages, busRouteProgress.reachedIdx + 1))
        : 0;
    const nextStageIdx = busRouteProgress.hasGps
        ? Math.min(totalStages - 1, Math.max(0, busRouteProgress.reachedIdx + 1))
        : 0;
    const nextStageName =
        totalStages > 0 && busRouteProgress.reachedIdx < totalStages - 1
            ? orderedRouteStages[nextStageIdx]?.stageName
            : null;

    // Vehicle status tag (Moving / Idle / Stopped / Offline)
    const rawApiStatus = String(liveBusData?.location?.status || '').trim();
    const vehicleStatus = !busRouteProgress.hasGps
        ? {
              label: 'Offline',
              dotColor: '#64748B',
              heroClass: 'bg-slate-500/20 border-slate-400/40 text-slate-300',
              mapPillClass: 'bg-slate-50/95 border-slate-300',
              mapTextColor: 'text-slate-600',
          }
        : isMoving
        ? {
              label: liveSpeed > 0 ? `Moving · ${Math.round(liveSpeed)} km/h` : 'Moving',
              dotColor: '#10B981',
              heroClass: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
              mapPillClass: 'bg-emerald-50/95 border-emerald-200',
              mapTextColor: 'text-emerald-700',
          }
        : rawApiStatus.toLowerCase() === 'idle' || ignitionActive
        ? {
              label: 'Idle',
              dotColor: '#F59E0B',
              heroClass: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
              mapPillClass: 'bg-amber-50/95 border-amber-200',
              mapTextColor: 'text-amber-700',
          }
        : {
              label: rawApiStatus || 'Stopped',
              dotColor: '#EF4444',
              heroClass: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
              mapPillClass: 'bg-rose-50/95 border-rose-200',
              mapTextColor: 'text-rose-700',
          };

    const initialCenter = busCoords;

    return (
        <div ref={containerRef} className="max-w-7xl mx-auto p-2.5 sm:p-4 lg:p-5 pb-20 lg:pb-6 overflow-x-hidden">
            <style>{customMapStyles}</style>

            {hasActivePass ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
                    {/* LEFT COLUMN (Mobile first fold): LIVE MAP CARD + DARK NAVY HERO CARD fitted to viewport */}
                    <div
                        className="lg:col-span-7 flex flex-col gap-3 sm:gap-3.5"
                        style={viewportFoldHeight ? { height: `${viewportFoldHeight}px` } : undefined}
                    >
                        {/* 1. LIVE MAP CARD (flex-1 dynamically fills remaining viewport height) */}
                        <div className="bg-white rounded-[20px] sm:rounded-[22px] overflow-hidden border border-[#E2E8F0] shadow-sm relative flex-1 min-h-[210px] sm:min-h-[250px] flex flex-col">
                            <div className="flex-1 w-full h-full relative">
                                {initialCenter ? (
                                    <MapContainer
                                        center={initialCenter}
                                        zoom={16}
                                        scrollWheelZoom={true}
                                        preferCanvas={false}
                                        zoomControl={false}
                                        attributionControl={false}
                                        className="absolute inset-0 z-0"
                                    >
                                        <TileLayer
                                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                            maxZoom={19}
                                        />
                                        <MapViewController
                                            targetCoords={
                                                mapFocus === 'bus'
                                                    ? busCoords
                                                    : mapFocus === 'stop'
                                                    ? stopCoords
                                                    : mapFocus === 'custom'
                                                    ? customFocusCoords
                                                    : null
                                            }
                                            zoom={16}
                                            bounds={mapFocus === 'fit' ? allBounds : null}
                                            triggerKey={focusTrigger}
                                            onUserInteract={() => setIsManualPan(true)}
                                        />

                                        {campusCoords && (
                                            <Circle
                                                center={campusCoords}
                                                radius={200}
                                                interactive={false}
                                                pathOptions={{
                                                    color: '#7C3AED',
                                                    fillColor: '#8B5CF6',
                                                    fillOpacity: 0.15,
                                                    weight: 2,
                                                    dashArray: '4, 4',
                                                }}
                                            />
                                        )}

                                        {campusCoords && (
                                            <Marker position={campusCoords} icon={campusIcon}>
                                                <Popup>
                                                    <b>🏁 Destination</b>
                                                    <br />
                                                    {destinationDisplayName}
                                                </Popup>
                                            </Marker>
                                        )}

                                        {originCoords && (
                                            <Marker position={originCoords} icon={originIcon}>
                                                <Popup>
                                                    <b>🚩 Route Origin</b>
                                                    <br />
                                                    {originDisplayName}
                                                </Popup>
                                            </Marker>
                                        )}

                                        {stopCoords && (
                                            <Marker position={stopCoords} icon={stopIcon}>
                                                <Popup>
                                                    <b>📍 Your Boarding Stop</b>
                                                    <br />
                                                    {stopDisplayName}
                                                </Popup>
                                            </Marker>
                                        )}

                                        {busCoords && (
                                            <AnimatedBusMarker
                                                position={busCoords}
                                                speed={liveSpeed}
                                                isMoving={isMoving}
                                                heading={busHeading}
                                                routePoints={orderedPolyline}
                                                isRoadGeometry={Boolean(roadGeometry && roadGeometry.length > 1)}
                                                followBus={mapFocus === 'bus' && !isManualPan}
                                                onAnimatedPosition={setAnimatedBusCoords}
                                            />
                                        )}
                                    </MapContainer>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F8FAFC] text-[#475569]">
                                        <div className="w-8 h-8 rounded-full border-2 border-[#0D9488] border-t-transparent animate-spin" />
                                        <span className="text-[12px] font-semibold">Locating live bus…</span>
                                    </div>
                                )}

                                {/* Responsive Top Overlay Row: Status Tag + Focus Pills (never overlap on mobile) */}
                                <div className="absolute top-2.5 left-2.5 right-2.5 z-[500] flex items-center justify-between gap-2 pointer-events-none">
                                    <div className={`pointer-events-auto min-w-0 max-w-[46%] sm:max-w-none inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-[12px] sm:rounded-[14px] border shadow-sm ${vehicleStatus.mapPillClass}`}>
                                        <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: vehicleStatus.dotColor }}
                                        />
                                        <span className={`text-[10.5px] sm:text-[11px] font-bold truncate ${vehicleStatus.mapTextColor}`}>
                                            {vehicleStatus.label}
                                        </span>
                                    </div>

                                    <div className="pointer-events-auto shrink-0 flex items-center gap-0.5 sm:gap-1 bg-white/95 p-0.5 sm:p-1 rounded-[12px] sm:rounded-[14px] border border-[#E2E8F0] shadow-sm">
                                        {[
                                            { id: 'bus', label: 'Bus', Icon: Bus, iconColor: '#0B1E36' },
                                            { id: 'stop', label: 'Stop', Icon: MapPin, iconColor: '#0F766E' },
                                            { id: 'fit', label: 'Fit', Icon: Crosshair, iconColor: '#475569' },
                                        ].map((btn) => {
                                            const active = mapFocus === btn.id;
                                            return (
                                                <button
                                                    key={btn.id}
                                                    onClick={() => handleMapFocus(btn.id)}
                                                    className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-[9px] sm:rounded-[10px] text-[10.5px] sm:text-[11px] font-bold transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-[#0B1E36] text-white'
                                                            : 'bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0]/60'
                                                    }`}
                                                >
                                                    <btn.Icon
                                                        size={11}
                                                        color={active ? '#FFFFFF' : btn.iconColor}
                                                    />
                                                    <span>{btn.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                {/* Floating Recenter Button (Shown when manually panned or unfocused) */}
                                {(isManualPan || mapFocus !== 'bus') && (
                                    <button
                                        onClick={handleRecenter}
                                        className="absolute bottom-3 right-3 z-[500] inline-flex items-center gap-1.5 px-3 py-2 rounded-[14px] bg-[#0B1E36] hover:bg-[#132C4E] text-white text-[11.5px] font-bold shadow-md border border-white/15 transition-all cursor-pointer"
                                        title="Recenter on Live Bus"
                                    >
                                        <Crosshair size={13} color="#2DD4BF" />
                                        <span>Recenter</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* 2. DARK NAVY LIVE BUS HERO CARD */}
                        <div className="bg-[#0B1E36] rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-5 text-white shadow-sm shrink-0">
                            <div className="flex items-center justify-between gap-2 mb-2 sm:mb-2.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${
                                            busRouteProgress.hasGps ? 'bg-[#2DD4BF]' : 'bg-[#F59E0B]'
                                        }`}
                                    />
                                    <span className="text-[11px] sm:text-[12px] font-bold tracking-wide text-[#2DD4BF] truncate">
                                        {busRouteProgress.hasGps ? 'LIVE' : 'TRACKING'} · {routeDisplayName}
                                    </span>
                                </div>
                                <span className="text-[11px] sm:text-[12px] font-semibold text-[#94A3B8] shrink-0">
                                    {busPlateNumber}
                                </span>
                            </div>

                            <p className="text-[12.5px] sm:text-[13px] text-[#CBD5E1] mb-1 truncate">
                                {etaToStop?.formattedTime === 'Already left'
                                    ? `Your stage · ${stopDisplayName}`
                                    : etaToStop?.formattedTime === 'Arrived'
                                    ? `Arrived at your stage · ${stopDisplayName}`
                                    : `Reaches your stage · ${stopDisplayName}`}
                            </p>

                            <div className="flex items-center justify-between gap-2 sm:gap-3 mb-3 sm:mb-4 flex-wrap">
                                <span className="text-[28px] sm:text-[34px] font-extrabold tracking-tight leading-none text-white">
                                    {etaToStop?.formattedTime
                                        ? etaToStop.formattedTime
                                        : busRouteProgress.hasGps
                                        ? 'On Route'
                                        : 'Waiting GPS'}
                                </span>
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-[12px] border text-[10.5px] sm:text-[11.5px] font-bold shrink-0 ${vehicleStatus.heroClass}`}
                                >
                                    <span
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                        style={{ backgroundColor: vehicleStatus.dotColor }}
                                    />
                                    <span>{vehicleStatus.label}</span>
                                </span>
                            </div>

                            {/* Horizontal Route Stage Progress Line (Synced with Map Animation) */}
                            {totalStages > 0 && (
                                <div className="relative h-6 flex items-center mb-3 mx-1.5">
                                    <div className="w-full h-[2.5px] bg-[#334155] rounded-full" />
                                    {busRouteProgress.hasGps && (
                                        <div
                                            className="absolute left-0 h-[2.5px] bg-[#2DD4BF] rounded-full transition-[width] duration-500 ease-linear"
                                            style={{ width: `${Math.max(0, Math.min(100, busRouteProgress.progressPct || 0))}%` }}
                                        />
                                    )}
                                    {(() => {
                                        const indices =
                                            totalStages <= 20
                                                ? orderedRouteStages.map((_, i) => i)
                                                : Array.from(
                                                      new Set([
                                                          ...Array.from({ length: 16 }, (_, i) =>
                                                              Math.round((i / 15) * (totalStages - 1))
                                                          ),
                                                          ...(studentStageIndex != null ? [studentStageIndex - 1] : []),
                                                      ])
                                                  ).sort((a, b) => a - b);
                                        return indices.map((stageIdx) => {
                                            const dotPct = totalStages > 1 ? (stageIdx / (totalStages - 1)) * 100 : 0;
                                            const isPassed =
                                                busRouteProgress.hasGps &&
                                                (busRouteProgress.progressPct >= dotPct - 0.5 ||
                                                    busRouteProgress.reachedIdx >= stageIdx);
                                            const isStudentStop =
                                                studentStageIndex != null && stageIdx + 1 === studentStageIndex;

                                            return (
                                                <div
                                                    key={`prog_${stageIdx}`}
                                                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                                                    style={{ left: `${dotPct}%` }}
                                                >
                                                    {isStudentStop && !isPassed ? (
                                                        <div className="w-3 h-3 rounded-full border-[2.5px] border-[#F97316] bg-[#0B1E36]" />
                                                    ) : isPassed ? (
                                                        <div className="w-2.5 h-2.5 rounded-full bg-[#2DD4BF]" />
                                                    ) : (
                                                        <div className="w-2.5 h-2.5 rounded-full border-2 border-[#64748B] bg-[#0B1E36]" />
                                                    )}
                                                </div>
                                            );
                                        });
                                    })()}
                                    {busRouteProgress.hasGps && (
                                        <div
                                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-[#2DD4BF] flex items-center justify-center border-2 border-[#2DD4BF]/35 shadow-sm z-10 transition-[left] duration-500 ease-linear"
                                            style={{ left: `${Math.max(0, Math.min(100, busRouteProgress.progressPct || 0))}%` }}
                                        >
                                            <Bus size={13} color="#0B1E36" />
                                        </div>
                                    )}
                                </div>
                            )}

                            <p className="text-[12px] text-[#94A3B8] truncate">
                                {busRouteProgress.hasGps
                                    ? `Crossed ${crossedCount} of ${totalStages} stages${
                                          nextStageName ? ` · next: ${nextStageName}` : ''
                                      }`
                                    : busRouteProgress.statusText || `${totalStages} stages on this route`}
                            </p>
                        </div>
                    </div>

                    {/* RIGHT COLUMN (Mobile bottom): ROUTE STAGES TIMELINE + DRIVER CONTACT */}
                    <div
                        className="lg:col-span-5 flex flex-col gap-3.5"
                        style={isDesktop && viewportFoldHeight ? { height: `${viewportFoldHeight}px` } : undefined}
                    >
                        {/* 3. ROUTE STAGES VERTICAL TIMELINE CARD */}
                        <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex-1 min-h-0 flex flex-col">
                            <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
                                <div className="flex items-center gap-2">
                                    <span className="w-1 h-4 rounded-full bg-[#0D9488]" />
                                    <h3 className="text-[16px] font-bold text-[#0F172A]">Route stages</h3>
                                </div>
                                <button
                                    onClick={() => setShowFullRouteModal(true)}
                                    className="inline-flex items-center gap-0.5 text-[13px] font-bold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                                >
                                    <span>Full schedule</span>
                                    <ChevronRight size={15} />
                                </button>
                            </div>

                            <div className="space-y-0 flex-1 min-h-0 overflow-y-auto pr-1">
                                {orderedRouteStages.map((stage, index) => {
                                    const isLast = index === orderedRouteStages.length - 1;
                                    const isStudentStop =
                                        studentStageIndex != null && index + 1 === studentStageIndex;
                                    const isBusHere =
                                        busRouteProgress.hasGps &&
                                        busRouteProgress.atStageIndex === index;
                                    const isPassed =
                                        busRouteProgress.hasGps &&
                                        busRouteProgress.reachedIdx >= index &&
                                        !isBusHere;
                                    const activeBusPos = animatedBusCoords || busCoords;
                                    const stageLat = Number(stage.latitude);
                                    const stageLng = Number(stage.longitude);
                                    let statusTime = '';
                                    if (isPassed) {
                                        statusTime = index === 0 ? 'Left' : 'Crossed';
                                    } else if (isBusHere) {
                                        statusTime = 'Bus here now';
                                    } else if (
                                        busRouteProgress.hasGps &&
                                        activeBusPos &&
                                        (busRouteProgress.reachedIdx >= 0 || isMoving) &&
                                        Number.isFinite(stageLat) &&
                                        Number.isFinite(stageLng)
                                    ) {
                                        const distKm = computeRouteDistanceKm(
                                            orderedRouteStages,
                                            activeBusPos[0],
                                            activeBusPos[1],
                                            busRouteProgress.reachedIdx,
                                            index
                                        );
                                        const effSpeed = liveSpeed >= 5 ? liveSpeed : 30;
                                        const mins = Math.max(1, Math.round((distKm / effSpeed) * 60));
                                        const arrDate = new Date(Date.now() + mins * 60000);
                                        const h = arrDate.getHours();
                                        const m = arrDate.getMinutes();
                                        const ampm = h >= 12 ? 'PM' : 'AM';
                                        const h12 = h % 12 || 12;
                                        const mStr = m < 10 ? `0${m}` : m;
                                        statusTime = `Est. ${h12}:${mStr} ${ampm}`;
                                    } else {
                                        const rawDist = isEveningTrip
                                            ? stage.distanceToDestination
                                            : stage.distanceFromStart;
                                        statusTime =
                                            stage.scheduledTime ||
                                            stage.arrivalTime ||
                                            (rawDist != null ? `${Number(rawDist).toFixed(1)} km` : '');
                                    }

                                    return (
                                        <button
                                            key={stage._id || `stage_${index}`}
                                            type="button"
                                            onClick={() => {
                                                if (stage.latitude && stage.longitude) {
                                                    handleLocateStage([
                                                        Number(stage.latitude),
                                                        Number(stage.longitude),
                                                    ]);
                                                }
                                            }}
                                            className="w-full text-left flex items-stretch gap-3 hover:bg-[#F8FAFC] rounded-xl px-1.5 transition-colors cursor-pointer"
                                        >
                                            <div className="flex flex-col items-center w-4 pt-2">
                                                <div
                                                    className={`w-3 h-3 rounded-full shrink-0 ${
                                                        isBusHere
                                                            ? 'bg-[#0B1E36] ring-4 ring-[#0D9488]/25'
                                                            : isStudentStop
                                                            ? 'bg-[#0D9488] ring-4 ring-[#0D9488]/20'
                                                            : isPassed
                                                            ? 'bg-[#0D9488]'
                                                            : 'bg-[#CBD5E1]'
                                                    }`}
                                                />
                                                {!isLast && (
                                                    <div className="relative w-[2px] flex-1 my-1 min-h-[20px] overflow-hidden rounded-full bg-[#E2E8F0]">
                                                        <div
                                                            className="absolute top-0 left-0 right-0 bg-[#0D9488] rounded-full transition-[height] duration-500 ease-linear"
                                                            style={{
                                                                height:
                                                                    busRouteProgress.hasGps &&
                                                                    busRouteProgress.inTransitAfterIdx === index
                                                                        ? `${Math.max(0, Math.min(100, busRouteProgress.segProgressPct || 0))}%`
                                                                        : isPassed
                                                                        ? '100%'
                                                                        : '0%',
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex-1 flex items-start justify-between gap-2 py-1.5 min-w-0">
                                                <div className="min-w-0">
                                                    <p
                                                        className={`text-[13.5px] leading-snug ${
                                                            isBusHere
                                                                ? 'font-extrabold text-[#0B1E36]'
                                                                : isStudentStop
                                                                ? 'font-bold text-[#0F766E]'
                                                                : 'font-semibold text-[#1E293B]'
                                                        }`}
                                                    >
                                                        {stage.stageName}
                                                    </p>
                                                    {isStudentStop && (
                                                        <span className="inline-block mt-0.5 text-[10.5px] font-bold text-[#0D9488]">
                                                            Your boarding stop
                                                        </span>
                                                    )}
                                                </div>
                                                {statusTime && (
                                                    <span
                                                        className={`text-[11.5px] shrink-0 pt-0.5 ${
                                                            isBusHere
                                                                ? 'font-bold text-[#0D9488]'
                                                                : 'font-medium text-[#64748B]'
                                                        }`}
                                                    >
                                                        {statusTime}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 4. DRIVER & CREW CONTACT CARD */}
                        <div className="bg-white rounded-[22px] p-4 border border-[#E2E8F0] shadow-sm flex items-center justify-between gap-3 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-[#E6FBF6] flex items-center justify-center shrink-0">
                                    <User size={18} color="#0D9488" />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-[10.5px] font-bold text-[#64748B] block">
                                        Vehicle Crew &amp; Driver
                                    </span>
                                    <p className="text-[14px] font-bold text-[#0F172A] truncate">
                                        {driverName}
                                    </p>
                                    {attendantName && (
                                        <p className="text-[11.5px] text-[#64748B] truncate">
                                            Attendant: {attendantName}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {driverPhone ? (
                                <a
                                    href={`tel:${driverPhone}`}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1E36] hover:bg-[#132C4E] text-white text-[12px] font-bold shrink-0 transition-colors"
                                >
                                    <Phone size={13} />
                                    <span>Call Driver</span>
                                </a>
                            ) : (
                                <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-bold shrink-0">
                                    Helpline Active
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                /* NO ACTIVE PASS EMPTY STATE (Matches Mobile App) */
                <div className="max-w-xl mx-auto space-y-4">
                    <div className="bg-white rounded-[22px] border border-[#E2E8F0] p-6 text-center shadow-sm">
                        <div className="w-16 h-16 rounded-2xl bg-[#ECFDF5] flex items-center justify-center mx-auto mb-3">
                            <Bus className="w-8 h-8 text-[#059669]" />
                        </div>
                        <h2 className="text-[18px] font-bold text-[#0F172A]">No Active Transport Pass</h2>
                        <p className="text-[13px] text-[#64748B] mt-1 leading-relaxed">
                            No active transport pass or bus allocation found for admission #{user?.admission_number || '—'}.
                        </p>

                        <div className="mt-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 text-left">
                            <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#B45309]">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>Need Transport Facility?</span>
                            </div>
                            <p className="text-[12px] text-[#92400E] mt-1 leading-relaxed">
                                If you recently enrolled for college bus transport or submitted an application, please contact the campus Transport Office to have your pass verified and activated.
                            </p>
                        </div>

                        <div className="mt-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5 text-left space-y-2.5">
                            <div className="flex items-start gap-2.5">
                                <Building2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[10.5px] font-bold text-[#64748B] block">
                                        Transport Cell Location
                                    </span>
                                    <span className="text-[12.5px] font-bold text-[#0F172A]">
                                        Room 104, Ground Floor, Admin Block
                                    </span>
                                </div>
                            </div>
                            <div className="h-px bg-[#E2E8F0]" />
                            <div className="flex items-start gap-2.5">
                                <Clock className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[10.5px] font-bold text-[#64748B] block">
                                        Helpdesk Timings
                                    </span>
                                    <span className="text-[12.5px] font-bold text-[#0F172A]">
                                        09:00 AM – 05:00 PM (Monday – Saturday)
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {requestsList.length > 0 && (
                        <div className="bg-white rounded-[22px] border border-[#E2E8F0] p-4 shadow-sm space-y-2.5">
                            <h3 className="text-[14px] font-bold text-[#0F172A]">Your Transport Applications</h3>
                            {requestsList.map((req, idx) => (
                                <div
                                    key={req.requestId || req.mongoId || idx}
                                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                                >
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-bold text-[#0F172A] truncate">
                                            {req.routeName || `Route #${req.routeId || idx + 1}`}
                                        </p>
                                        <p className="text-[11.5px] text-[#64748B] truncate">
                                            Stop: {req.stopName || 'Designated Stop'}
                                        </p>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                                            req.status?.toLowerCase() === 'approved'
                                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                                : req.status?.toLowerCase() === 'rejected'
                                                ? 'bg-[#FEE2E2] text-[#DC2626]'
                                                : 'bg-[#FEF3C7] text-[#B45309]'
                                        }`}
                                    >
                                        {req.status || 'PENDING'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* MODAL: FULL BUS ROUTE SCHEDULE */}
            {hasActivePass && showFullRouteModal && (
                <div className="fixed inset-0 z-[2000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
                    <div className="bg-white rounded-[22px] max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-[#E2E8F0] overflow-hidden">
                        <div className="p-4 sm:px-5 bg-[#0B1E36] text-white flex items-center justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    {activePass.routeId && (
                                        <span className="px-2 py-0.5 rounded bg-[#0D9488] text-white text-xs font-bold">
                                            {activePass.routeId}
                                        </span>
                                    )}
                                    <h3 className="font-bold text-base">Route Schedule (Both Directions)</h3>
                                </div>
                                <p className="text-xs text-[#CBD5E1] mt-0.5">
                                    Morning Start: <strong>{MORNING_ORIGIN_START_TIME}</strong> • Evening Dispersal:{' '}
                                    <strong>{EVENING_CAMPUS_START_TIME}</strong>
                                </p>
                            </div>
                            <button
                                onClick={() => setShowFullRouteModal(false)}
                                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="overflow-y-auto p-3 sm:p-4 space-y-2 divide-y divide-[#E2E8F0]">
                            {allRouteStages.map((stage, idx) => {
                                const isStudentStop =
                                    activePass?.stopName &&
                                    stage.stageName?.trim().toLowerCase() === activePass.stopName.trim().toLowerCase();
                                const isOrigin = idx === 0;
                                const isCampus =
                                    stage.isCampusDestination ||
                                    (idx === allRouteStages.length - 1 &&
                                        stage.stageName?.toUpperCase().includes('PYDAH'));
                                const coords = [Number(stage.latitude), Number(stage.longitude)];
                                const metrics = getStageMetrics(stage);

                                return (
                                    <div
                                        key={`modal_stage_${idx}`}
                                        className={`pt-2.5 first:pt-0 flex items-center justify-between gap-3 text-xs ${
                                            isStudentStop ? 'bg-[#E6FBF6] -mx-2 px-2.5 py-2.5 rounded-xl' : ''
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                            <div
                                                className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${
                                                    isStudentStop
                                                        ? 'bg-[#0D9488] text-white'
                                                        : isCampus
                                                        ? 'bg-[#7C3AED] text-white'
                                                        : isOrigin
                                                        ? 'bg-[#0284C7] text-white'
                                                        : 'bg-[#F1F5F9] text-[#475569]'
                                                }`}
                                            >
                                                {isCampus ? '🎓' : isOrigin ? '🚩' : idx + 1}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span
                                                        className={`font-bold text-sm ${
                                                            isStudentStop ? 'text-[#0F766E]' : 'text-[#0F172A]'
                                                        }`}
                                                    >
                                                        {stage.stageName}
                                                    </span>
                                                    {isStudentStop && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#0D9488] text-white text-[9px] font-bold">
                                                            Your Stop
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1 text-xs">
                                                    <div className="bg-[#F8FAFC] px-2 py-1 rounded text-[#334155] font-medium">
                                                        🌅 Pickup: <strong>~{metrics.morningScheduledTime}</strong>
                                                    </div>
                                                    <div className="bg-[#F8FAFC] px-2 py-1 rounded text-[#334155] font-medium">
                                                        🌇 Drop: <strong>~{metrics.eveningScheduledTime}</strong>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => handleLocateStage(coords)}
                                            className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-[#E2E8F0]/60 text-[#0B1E36] font-bold text-[11px] rounded-lg border border-[#E2E8F0] shrink-0 cursor-pointer"
                                        >
                                            Locate
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Transport;
