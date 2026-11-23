export declare class Music {
    private ctx;
    private bus;
    private layers;
    private target;
    private intensity;
    private timer;
    private nextTime;
    private step;
    private motif;
    private motifIdx;
    private shift;
    private droneStarted;
    private noise;
    private enabled;
    constructor(ctx: AudioContext, bus: AudioNode);
    /** whether notes should be scheduled at all (music pref on and level > 0) */
    setEnabled(on: boolean): void;
    setIntensity(v: number): void;
    start(): void;
    private startDrone;
    private pluck;
    /** breathy reed: sine + octave partial with vibrato, plus band-passed noise */
    private ney;
    private drum;
    private tick;
    private note;
    private scheduleStep;
}
