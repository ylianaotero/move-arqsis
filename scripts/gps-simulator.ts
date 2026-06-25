/**
 * GPS device simulator: discovers in_progress transfers via transfers API
 * and posts positions to telemetry every 10 seconds.
 *
 * With MOVEMENT_MODE=route (default), advances origin → destination at
 * ROUTE_SPEED_METERS per tick when the transfer exposes coordinates.
 * Falls back to random drift when coordinates are missing.
 *
 * Usage:
 *   npm run demo:gps
 *   BASE_URL=http://localhost:8080 npm run demo:gps
 *   MOVEMENT_MODE=drift npm run demo:gps
 *   GPS_PROLONGED_STOP_PROBABILITY=0.08 npm run demo:gps
 */

import { advanceAlongRoute, hasRouteCoordinates, type GeoCoordinate } from './gpsRoute';

const DEFAULT_BASE_URL = 'http://localhost:8080';
const GPS_INTERVAL_MS = 10_000;
const DEFAULT_VEHICLES_CACHE_SECONDS = 60;
const DEFAULT_ROUTE_SPEED_METERS = 500;

/** Montevideo area (approx.) for synthetic drift when route coords are unavailable. */
const BBOX = {
    latMin: -34.92,
    latMax: -34.88,
    lngMin: -56.22,
    lngMax: -56.14,
};

const DRIFT_STEP = 0.0008;

interface TransferRoutePoint {
    label: string;
    latitude?: number;
    longitude?: number;
}

interface TransferRow {
    id: string;
    status: string;
    vehicleId: string | null;
    origin: TransferRoutePoint;
    destination: TransferRoutePoint;
}

interface VehicleRow {
    id: string;
    gpsDeviceId: string;
}

interface ActiveDevice {
    transferId: string;
    vehicleId: string;
    gpsDeviceId: string;
    origin: TransferRoutePoint;
    destination: TransferRoutePoint;
}

export interface DeviceState {
    transferId: string;
    latitude: number;
    longitude: number;
    headingLat: number;
    headingLng: number;
    movement: 'route' | 'drift' | 'line';
    routeDestination?: GeoCoordinate;
    /** Ticks left holding position still (prolonged-stop demo). */
    stopTicksRemaining: number;
    /** Ticks before another random stop may start. */
    stopCooldownTicks: number;
}

interface SimulatorConfig {
    baseUrl: string;
    intervalMs: number;
    vehiclesCacheMs: number;
    movementMode: 'route' | 'drift' | 'line';
    routeSpeedMeters: number;
    logLevel: 'debug' | 'info' | 'warn';
    operatorEmail: string;
    authPassword: string;
    /** Per-tick chance to start a prolonged stop while moving (0 disables). */
    prolongedStopProbability: number;
    /** How long to hold position when a stop starts (minutes). */
    prolongedStopMinutes: number;
    prolongedStopDurationTicks: number;
    prolongedStopCooldownTicks: number;
}

function loadConfig(): SimulatorConfig {
    const vehiclesCacheSeconds = readPositiveInt(
        process.env.VEHICLES_CACHE_SECONDS,
        DEFAULT_VEHICLES_CACHE_SECONDS
    );
    const rawMode = process.env.MOVEMENT_MODE ?? 'route';
    const movementMode =
        rawMode === 'drift' ? 'drift' : rawMode === 'line' ? 'line' : 'route';
    const logLevel = process.env.LOG_LEVEL === 'debug' ? 'debug' : 'info';

    const authPassword =
        process.env.MOVE_AUTH_PASSWORD ??
        process.env.GPS_AUTH_PASSWORD ??
        process.env.AUTH_PASSWORD ??
        '';

    const intervalMs = GPS_INTERVAL_MS;
    const prolongedStopMinutes = readPositiveInt(process.env.GPS_PROLONGED_STOP_MINUTES, 6);
    const prolongedStopProbability = readProbability(
        process.env.GPS_PROLONGED_STOP_PROBABILITY,
        0.04
    );
    const prolongedStopCooldownTicks = readPositiveInt(
        process.env.GPS_PROLONGED_STOP_COOLDOWN_TICKS,
        90
    );

    return {
        baseUrl: (process.env.BASE_URL ?? DEFAULT_BASE_URL).replace(/\/$/, ''),
        intervalMs,
        vehiclesCacheMs: vehiclesCacheSeconds * 1000,
        movementMode,
        routeSpeedMeters: readPositiveInt(
            process.env.ROUTE_SPEED_METERS,
            DEFAULT_ROUTE_SPEED_METERS
        ),
        logLevel,
        operatorEmail: process.env.GPS_OPERATOR_EMAIL ?? 'operator@move.com',
        authPassword,
        prolongedStopProbability,
        prolongedStopMinutes,
        prolongedStopDurationTicks: minutesToTicks(prolongedStopMinutes, intervalMs),
        prolongedStopCooldownTicks,
    };
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function readProbability(raw: string | undefined, fallback: number): number {
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
        return fallback;
    }
    return parsed;
}

export function minutesToTicks(minutes: number, intervalMs: number): number {
    return Math.max(2, Math.ceil((minutes * 60_000) / intervalMs));
}

function log(config: SimulatorConfig, level: 'debug' | 'info' | 'warn', message: string): void {
    if (level === 'debug' && config.logLevel !== 'debug') {
        return;
    }
    const prefix = `[gps-simulator] ${new Date().toISOString()}`;
    if (level === 'warn') {
        console.warn(`${prefix} ${message}`);
    } else {
        console.log(`${prefix} ${message}`);
    }
}

function randomInRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function emptyStopFields(): Pick<DeviceState, 'stopTicksRemaining' | 'stopCooldownTicks'> {
    return { stopTicksRemaining: 0, stopCooldownTicks: 0 };
}

function initialDriftState(transferId: string): DeviceState {
    const latitude = randomInRange(BBOX.latMin, BBOX.latMax);
    const longitude = randomInRange(BBOX.lngMin, BBOX.lngMax);
    return {
        transferId,
        latitude,
        longitude,
        headingLat: Math.random() > 0.5 ? 1 : -1,
        headingLng: Math.random() > 0.5 ? 1 : -1,
        movement: 'drift',
        ...emptyStopFields(),
    };
}

function initialRouteState(
    transferId: string,
    origin: TransferRoutePoint,
    destination: TransferRoutePoint
): DeviceState {
    return {
        transferId,
        latitude: origin.latitude!,
        longitude: origin.longitude!,
        headingLat: 0,
        headingLng: 0,
        movement: 'route',
        routeDestination: {
            latitude: destination.latitude!,
            longitude: destination.longitude!,
        },
        ...emptyStopFields(),
    };
}

function initialDeviceState(
    config: SimulatorConfig,
    device: ActiveDevice
): DeviceState {
    if (
        config.movementMode === 'route' &&
        hasRouteCoordinates(device.origin, device.destination)
    ) {
        log(
            config,
            'info',
            `Route mode for transfer ${device.transferId}: ${device.origin.label} → ${device.destination.label}`
        );
        return initialRouteState(device.transferId, device.origin, device.destination);
    }

    if (config.movementMode === 'route') {
        log(
            config,
            'warn',
            `Transfer ${device.transferId} has no route coordinates — using drift fallback`
        );
    }

    const state = initialDriftState(device.transferId);
    return { ...state, movement: config.movementMode === 'line' ? 'line' : 'drift' };
}

function advanceDrift(state: DeviceState): DeviceState {
    const latitude = clamp(
        state.latitude + (Math.random() - 0.5) * DRIFT_STEP * 2,
        BBOX.latMin,
        BBOX.latMax
    );
    const longitude = clamp(
        state.longitude + (Math.random() - 0.5) * DRIFT_STEP * 2,
        BBOX.lngMin,
        BBOX.lngMax
    );
    return { ...state, latitude, longitude };
}

function advanceLine(state: DeviceState): DeviceState {
    let { latitude, longitude, headingLat, headingLng } = state;
    latitude += headingLat * DRIFT_STEP;
    longitude += headingLng * DRIFT_STEP;

    if (latitude <= BBOX.latMin || latitude >= BBOX.latMax) {
        headingLat *= -1;
        latitude = clamp(latitude, BBOX.latMin, BBOX.latMax);
    }
    if (longitude <= BBOX.lngMin || longitude >= BBOX.lngMax) {
        headingLng *= -1;
        longitude = clamp(longitude, BBOX.lngMin, BBOX.lngMax);
    }

    return { ...state, latitude, longitude, headingLat, headingLng };
}

function advancePosition(config: SimulatorConfig, state: DeviceState): DeviceState {
    if (state.movement === 'route' && state.routeDestination) {
        const next = advanceAlongRoute(
            { latitude: state.latitude, longitude: state.longitude },
            state.routeDestination,
            config.routeSpeedMeters
        );
        return { ...state, latitude: next.latitude, longitude: next.longitude };
    }

    if (state.movement === 'line') {
        return advanceLine(state);
    }

    return advanceDrift(state);
}

export interface ProlongedStopTickConfig {
    prolongedStopProbability: number;
    prolongedStopDurationTicks: number;
    prolongedStopCooldownTicks: number;
}

/** Advances one simulator tick: may hold position for prolonged-stop detection (F15). */
export function tickDevicePosition(
    movementConfig: SimulatorConfig,
    state: DeviceState,
    random: () => number = Math.random
): DeviceState {
    if (state.stopTicksRemaining > 0) {
        const stopTicksRemaining = state.stopTicksRemaining - 1;
        return {
            ...state,
            stopTicksRemaining,
            ...(stopTicksRemaining === 0
                ? { stopCooldownTicks: movementConfig.prolongedStopCooldownTicks }
                : {}),
        };
    }

    let next = { ...state };
    if (next.stopCooldownTicks > 0) {
        next = { ...next, stopCooldownTicks: next.stopCooldownTicks - 1 };
    }

    if (
        movementConfig.prolongedStopProbability > 0 &&
        next.stopCooldownTicks === 0 &&
        random() < movementConfig.prolongedStopProbability
    ) {
        return {
            ...next,
            stopTicksRemaining: movementConfig.prolongedStopDurationTicks,
        };
    }

    return advancePosition(movementConfig, next);
}

async function fetchJson<T>(url: string, accessToken?: string): Promise<T> {
    const headers: Record<string, string> = {};
    if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
    }
    const response = await fetch(url, { headers });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return (await response.json()) as T;
}

async function loginOperator(config: SimulatorConfig): Promise<string | undefined> {
    if (!config.authPassword) {
        log(
            config,
            'warn',
            'Sin MOVE_AUTH_PASSWORD/GPS_AUTH_PASSWORD: GET /transfers y /transfers/vehicles pueden fallar vía gateway'
        );
        return undefined;
    }

    const response = await fetch(`${config.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: config.operatorEmail,
            password: config.authPassword,
        }),
    });
    if (!response.ok) {
        throw new Error(`Operator login failed HTTP ${response.status}`);
    }
    const body = (await response.json()) as { access_token?: string };
    if (!body.access_token) {
        throw new Error('Operator login response missing access_token');
    }
    return body.access_token;
}

class GpsSimulator {
    private readonly deviceStates = new Map<string, DeviceState>();
    private vehiclesCache: VehicleRow[] | null = null;
    private vehiclesCachedAt = 0;
    private operatorAccessToken?: string;

    constructor(private readonly config: SimulatorConfig) {}

    async run(): Promise<void> {
        this.operatorAccessToken = await loginOperator(this.config);
        log(
            this.config,
            'info',
            `Starting (baseUrl=${this.config.baseUrl}, interval=${this.config.intervalMs}ms, ` +
                `movement=${this.config.movementMode}, routeStep=${this.config.routeSpeedMeters}m, ` +
                `prolongedStopP=${this.config.prolongedStopProbability}, ` +
                `prolongedStopMin=${this.config.prolongedStopMinutes})`
        );
        log(this.config, 'info', 'Waiting for in_progress transfers — create them via Postman/operador.');

        for (;;) {
            try {
                await this.tick();
            } catch (error) {
                log(this.config, 'warn', `Tick failed: ${formatError(error)}`);
            }
            await sleep(this.config.intervalMs);
        }
    }

    private async tick(): Promise<void> {
        const activeDevices = await this.discoverActiveDevices();
        this.pruneInactiveDevices(activeDevices);

        if (activeDevices.length === 0) {
            log(this.config, 'info', 'No in_progress transfers with vehicle — idle');
            return;
        }

        for (const device of activeDevices) {
            await this.emitPosition(device);
        }
    }

    private async discoverActiveDevices(): Promise<ActiveDevice[]> {
        const { transfers } = await fetchJson<{ transfers: TransferRow[] }>(
            `${this.config.baseUrl}/transfers`,
            this.operatorAccessToken
        );
        const inProgress = transfers.filter(
            (transfer) => transfer.status === 'in_progress' && transfer.vehicleId
        );

        if (inProgress.length === 0) {
            return [];
        }

        const vehicles = await this.getVehicles();
        const gpsByVehicleId = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.gpsDeviceId]));

        const active: ActiveDevice[] = [];
        for (const transfer of inProgress) {
            const vehicleId = transfer.vehicleId!;
            const gpsDeviceId = gpsByVehicleId.get(vehicleId);
            if (!gpsDeviceId) {
                log(
                    this.config,
                    'warn',
                    `Transfer ${transfer.id} vehicle ${vehicleId} has no gpsDeviceId — skipped`
                );
                continue;
            }
            active.push({
                transferId: transfer.id,
                vehicleId,
                gpsDeviceId,
                origin: transfer.origin,
                destination: transfer.destination,
            });
        }
        return active;
    }

    private async getVehicles(): Promise<VehicleRow[]> {
        const now = Date.now();
        if (this.vehiclesCache && now - this.vehiclesCachedAt < this.config.vehiclesCacheMs) {
            return this.vehiclesCache;
        }

        const vehicles = await fetchJson<VehicleRow[]>(
            `${this.config.baseUrl}/transfers/vehicles`,
            this.operatorAccessToken
        );
        this.vehiclesCache = vehicles;
        this.vehiclesCachedAt = now;
        log(this.config, 'debug', `Refreshed vehicles cache (${vehicles.length} vehicles)`);
        return vehicles;
    }

    private pruneInactiveDevices(activeDevices: ActiveDevice[]): void {
        const activeGpsIds = new Set(activeDevices.map((device) => device.gpsDeviceId));
        for (const gpsDeviceId of this.deviceStates.keys()) {
            if (!activeGpsIds.has(gpsDeviceId)) {
                this.deviceStates.delete(gpsDeviceId);
                log(this.config, 'info', `Stopped tracking device ${gpsDeviceId} (transfer no longer active)`);
            }
        }
    }

    private async emitPosition(device: ActiveDevice): Promise<void> {
        let state = this.deviceStates.get(device.gpsDeviceId);
        if (!state || state.transferId !== device.transferId) {
            state = initialDeviceState(this.config, device);
            this.deviceStates.set(device.gpsDeviceId, state);
            log(
                this.config,
                'info',
                `Tracking device ${device.gpsDeviceId} for transfer ${device.transferId} (${state.movement})`
            );
        }

        const previous = state;
        const next = tickDevicePosition(this.config, state);
        this.deviceStates.set(device.gpsDeviceId, next);

        if (next.stopTicksRemaining > 0 && previous.stopTicksRemaining === 0) {
            log(
                this.config,
                'info',
                `Device ${device.gpsDeviceId} prolonged stop started (~${this.config.prolongedStopMinutes} min) ` +
                    `at lat=${next.latitude.toFixed(5)} lng=${next.longitude.toFixed(5)}`
            );
        } else if (next.stopTicksRemaining === 0 && previous.stopTicksRemaining === 1) {
            log(this.config, 'info', `Device ${device.gpsDeviceId} resumed movement after prolonged stop`);
        } else if (next.stopTicksRemaining > 0) {
            log(
                this.config,
                'debug',
                `Device ${device.gpsDeviceId} holding position (${next.stopTicksRemaining} ticks left)`
            );
        }

        const recordedAt = new Date().toISOString();
        const response = await fetch(`${this.config.baseUrl}/telemetry/gps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: device.gpsDeviceId,
                latitude: next.latitude,
                longitude: next.longitude,
                recordedAt,
            }),
        });

        if (response.status === 201) {
            const body = (await response.json()) as { transferId?: string | null };
            log(
                this.config,
                'info',
                `GPS ${device.gpsDeviceId} transfer=${body.transferId ?? 'none'} ` +
                    `lat=${next.latitude.toFixed(5)} lng=${next.longitude.toFixed(5)} → 201`
            );
            return;
        }

        if (response.status === 403) {
            const body = await response.text();
            log(
                this.config,
                'warn',
                `GPS ${device.gpsDeviceId} rejected (403) — device may not be projected yet. ${body}`
            );
            return;
        }

        const body = await response.text();
        log(
            this.config,
            'warn',
            `GPS ${device.gpsDeviceId} failed HTTP ${response.status}: ${body}`
        );
    }
}

function formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
    const config = loadConfig();
    const simulator = new GpsSimulator(config);
    await simulator.run();
}

const isCliEntry =
    typeof process.argv[1] === 'string' && process.argv[1].includes('gps-simulator');

if (isCliEntry) {
    main().catch((error) => {
        console.error('[gps-simulator] Fatal error:', error);
        process.exit(1);
    });
}
