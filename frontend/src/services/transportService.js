import api from '../config/api';

const transportService = {
    getRoutes: () => {
        return api.get('/transport/routes');
    },

    getBuses: () => {
        return api.get('/transport/buses');
    },

    createRequest: (data) => {
        return api.post('/transport/request', data);
    },

    getMyRequests: () => {
        return api.get('/transport/my-requests');
    },

    getMyTransportDetails: (admissionNumber, pinNumber) => {
        const params = new URLSearchParams();
        if (admissionNumber) params.append('admission_number', admissionNumber);
        if (pinNumber && pinNumber !== admissionNumber) params.append('pin_no', pinNumber);
        const query = params.toString() ? `?${params.toString()}` : '';
        return api.get(`/transport/my-details${query}`);
    },

    getLiveBusLocation: (busNumber) => {
        const cleanKey = busNumber ? `/${encodeURIComponent(busNumber)}` : '';
        return api.get(`/transport/gps/live-location${cleanKey}`);
    }
};

export default transportService;
