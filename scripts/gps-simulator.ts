/**
 * GPS device simulator: discovers in_progress transfers via transfers API
 * and posts positions to telemetry every 10 seconds.
 *
 * Usage:
 *   npm run demo:gps
 *   BASE_URL=http://localhost:8080 npm run demo:gps
 */

const DEFAULT_BASE_URL = 'http://localhost:8080';
const GPS_INTERVAL_MS = 10_000;
const DEFAULT_VEHICLES_CACHE_SECONDS = 60;

/** Montevideo area (approx.) for synthetic movement. */
const BBOX = {
    latMin: -34.92,
    latMax: -34.88,
    lngMin: -56.22,
    lngMax: -56.14,
};

const DRIFT_STEP = 0.0008;

interface TransferRow {
    id: string;
    status: string;
    vehicleId: string | null;
}

interface VehicleRow {
    id: string;
    gpsDeviceId: string;
}

interface ActiveDevice {
    transferId: string;
    vehicleId: string;
    gpsDeviceId: string;
}

interface DeviceState {
    transferId: string;
    latitude: number;
    longitude: number;
    headingLat: number;
    headingLng: number;
}

interface SimulatorConfig {
    baseUrl: string;
    intervalMs: number;
    vehiclesCacheMs: number;
    movementMode: 'drift' | 'line';
    logLevel: 'debug' | 'info' | 'warn';
}

function loadConfig(): SimulatorConfig {
    const vehiclesCacheSeconds = readPositiveInt(
        process.env.VEHICLES_CACHE_SECONDS,
        DEFAULT_VEHICLES_CACHE_SECONDS
    );
    const movementMode = process.env.MOVEMENT_MODE === 'line' ? 'line' : 'drift';
    const logLevel = process.env.LOG_LEVEL === 'debug' ? 'debug' : 'info';

    return {
        baseUrl: (process.env.BASE_URL ?? DEFAULT_BASE_URL).replace(/\/$/, ''),
        intervalMs: GPS_INTERVAL_MS,
        vehiclesCacheMs: vehiclesCacheSeconds * 1000,
        movementMode,
        logLevel,
    };
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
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

function initialDeviceState(transferId: string): DeviceState {
    const latitude = randomInRange(BBOX.latMin, BBOX.latMax);
    const longitude = randomInRange(BBOX.lngMin, BBOX.lngMax);
    return {
        transferId,
        latitude,
        longitude,
        headingLat: Math.random() > 0.5 ? 1 : -1,
        headingLng: Math.random() > 0.5 ? 1 : -1,
    };
}

function advancePosition(config: SimulatorConfig, state: DeviceState): DeviceState {
    if (config.movementMode === 'line') {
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

    const latitude = clamp(state.latitude + (Math.random() - 0.5) * DRIFT_STEP * 2, BBOX.latMin, BBOX.latMax);
    const longitude = clamp(state.longitude + (Math.random() - 0.5) * DRIFT_STEP * 2, BBOX.lngMin, BBOX.lngMax);
    return { ...state, latitude, longitude };
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return (await response.json()) as T;
}

class GpsSimulator {
    private readonly deviceStates = new Map<string, DeviceState>();
    private vehiclesCache: VehicleRow[] | null = null;
    private vehiclesCachedAt = 0;

    constructor(private readonly config: SimulatorConfig) {}

    async run(): Promise<void> {
        log(this.config, 'info', `Starting (baseUrl=${this.config.baseUrl}, interval=${this.config.intervalMs}ms)`);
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
            `${this.config.baseUrl}/transfers`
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
            });
        }
        return active;
    }

    private async getVehicles(): Promise<VehicleRow[]> {
        const now = Date.now();
        if (this.vehiclesCache && now - this.vehiclesCachedAt < this.config.vehiclesCacheMs) {
            return this.vehiclesCache;
        }

        const vehicles = await fetchJson<VehicleRow[]>(`${this.config.baseUrl}/transfers/vehicles`);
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
            state = initialDeviceState(device.transferId);
            this.deviceStates.set(device.gpsDeviceId, state);
            log(
                this.config,
                'info',
                `Tracking device ${device.gpsDeviceId} for transfer ${device.transferId}`
            );
        }

        const next = advancePosition(this.config, state);
        this.deviceStates.set(device.gpsDeviceId, next);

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

main().catch((error) => {
    console.error('[gps-simulator] Fatal error:', error);
    process.exit(1);
});
