import { describe, expect, it } from 'vitest';

import { minutesToTicks, tickDevicePosition, type DeviceState } from './gps-simulator';

function baseState(overrides: Partial<DeviceState> = {}): DeviceState {
    return {
        transferId: 't1',
        latitude: -34.9,
        longitude: -56.19,
        headingLat: 1,
        headingLng: 0,
        movement: 'drift',
        stopTicksRemaining: 0,
        stopCooldownTicks: 0,
        ...overrides,
    };
}

const movementConfig = {
    movementMode: 'drift' as const,
    routeSpeedMeters: 500,
    prolongedStopProbability: 0,
    prolongedStopMinutes: 6,
    prolongedStopDurationTicks: 36,
    prolongedStopCooldownTicks: 90,
    intervalMs: 10_000,
    baseUrl: 'http://localhost:8080',
    vehiclesCacheMs: 60_000,
    logLevel: 'info' as const,
    operatorEmail: 'op@move.com',
    authPassword: '',
};

describe('minutesToTicks', () => {
    it('converts minutes to GPS ticks (10s interval)', () => {
        expect(minutesToTicks(6, 10_000)).toBe(36);
        expect(minutesToTicks(5, 10_000)).toBe(30);
    });
});

describe('tickDevicePosition prolonged stop', () => {
    it('holds coordinates while stopTicksRemaining is positive', () => {
        const stopped = baseState({ stopTicksRemaining: 3, latitude: -34.5, longitude: -56.1 });
        const next = tickDevicePosition(movementConfig, stopped, () => 0);

        expect(next.latitude).toBe(-34.5);
        expect(next.longitude).toBe(-56.1);
        expect(next.stopTicksRemaining).toBe(2);
    });

    it('starts cooldown when a stop ends', () => {
        const stopping = baseState({ stopTicksRemaining: 1 });
        const next = tickDevicePosition(movementConfig, stopping, () => 0);

        expect(next.stopTicksRemaining).toBe(0);
        expect(next.stopCooldownTicks).toBe(90);
    });

    it('sometimes enters prolonged stop when probability hits', () => {
        const moving = baseState();
        const next = tickDevicePosition(
            { ...movementConfig, prolongedStopProbability: 1 },
            moving,
            () => 0
        );

        expect(next.stopTicksRemaining).toBe(36);
        expect(next.latitude).toBe(moving.latitude);
        expect(next.longitude).toBe(moving.longitude);
    });

    it('does not start a stop during cooldown', () => {
        const cooling = baseState({ stopCooldownTicks: 5 });
        const next = tickDevicePosition(
            { ...movementConfig, prolongedStopProbability: 1 },
            cooling,
            () => 0
        );

        expect(next.stopTicksRemaining).toBe(0);
        expect(next.stopCooldownTicks).toBe(4);
    });
});
