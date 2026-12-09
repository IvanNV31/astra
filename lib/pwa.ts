// AST-055: estado de instalación, conexión y actualización de la PWA.
// Las dependencias del navegador se inyectan para poder probar el flujo sin un navegador real.
export type InstallPlatform = "ios" | "android" | "desktop";
export interface PwaSnapshot {
  supported: boolean; // Service worker disponible en contexto seguro (HTTPS o localhost).
  online: boolean;
  installed: boolean;
  canPrompt: boolean; // El navegador ofreció su diálogo de instalación (beforeinstallprompt).
  updateReady: boolean; // Hay una versión nueva descargada esperando a activarse.
  platform: InstallPlatform;
}
interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
type Listener = (event: Event) => void;
interface EventSource { addEventListener(type: string, listener: Listener): void; removeEventListener(type: string, listener: Listener): void }
export interface WorkerLike extends EventSource { state: string; postMessage(message: unknown): void }
export interface RegistrationLike extends EventSource { waiting: WorkerLike | null; installing: WorkerLike | null; update(): Promise<unknown> }
export interface PwaEnvironment {
  window: EventSource & { location: { reload(): void } };
  navigator: { onLine: boolean; userAgent: string; maxTouchPoints?: number; standalone?: boolean;
    serviceWorker?: EventSource & { controller: unknown; register(url: string, options?: { scope?: string; updateViaCache?: "none" }): Promise<RegistrationLike> } };
  secure: boolean;
  standalone: () => boolean;
  register: boolean; // Solo en el build exportado; en desarrollo no hay sw.js.
}

export function installPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "desktop";
}

export class PwaController {
  private state: PwaSnapshot;
  private listeners = new Set<() => void>();
  private cleanups: (() => void)[] = [];
  private deferred: InstallPromptEvent | null = null;
  private registration: RegistrationLike | null = null;
  private reloading = false;
  private env: PwaEnvironment;
  constructor(env: PwaEnvironment) {
    this.env = env;
    const { navigator } = env;
    this.state = { supported: env.secure && !!navigator.serviceWorker, online: navigator.onLine, canPrompt: false, updateReady: false,
      installed: env.standalone() || navigator.standalone === true, platform: installPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0) };
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit(value: Partial<PwaSnapshot>) { this.state = { ...this.state, ...value }; this.listeners.forEach(listener => listener()); }
  private on(target: EventSource, type: string, listener: Listener) { target.addEventListener(type, listener); this.cleanups.push(() => target.removeEventListener(type, listener)); }

  start() {
    const { window } = this.env;
    this.on(window, "online", () => this.emit({ online: true }));
    this.on(window, "offline", () => this.emit({ online: false }));
    this.on(window, "beforeinstallprompt", event => {
      event.preventDefault(); // Astra muestra su propio botón en la guía de instalación.
      this.deferred = event as InstallPromptEvent;
      this.emit({ canPrompt: true });
    });
    this.on(window, "appinstalled", () => { this.deferred = null; this.emit({ installed: true, canPrompt: false }); });
    if (this.state.supported && this.env.register) void this.registerWorker();
    return () => this.dispose();
  }
  dispose() { this.cleanups.splice(0).forEach(cleanup => cleanup()); }

  private async registerWorker() {
    const container = this.env.navigator.serviceWorker!;
    // Tras aceptar una actualización, el nuevo worker toma el control: recargar una sola vez.
    // En la primera instalación también cambia el controlador, pero no se interrumpe a nadie.
    this.on(container, "controllerchange", () => {
      if (!this.reloading) return;
      this.reloading = false;
      this.env.window.location.reload();
    });
    try {
      const registration = this.registration = await container.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const track = (worker: WorkerLike | null) => {
        if (!worker) return;
        const check = () => { if (worker.state === "installed" && container.controller) this.emit({ updateReady: true }); };
        this.on(worker, "statechange", check); check();
      };
      if (registration.waiting && container.controller) this.emit({ updateReady: true });
      track(registration.installing);
      this.on(registration, "updatefound", () => track(registration.installing));
    } catch { this.emit({ supported: false }); }
  }
  /** Busca una versión nueva (por ejemplo al volver a la pestaña). */
  async checkForUpdate() { try { await this.registration?.update(); } catch { /* Sin conexión: se reintenta más tarde. */ } }
  /** Activa la versión descargada; la página se recarga cuando el nuevo worker toma el control. */
  applyUpdate() {
    const waiting = this.registration?.waiting;
    if (!waiting) return false;
    this.reloading = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
    return true;
  }
  async promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
    const deferred = this.deferred;
    if (!deferred) return "unavailable";
    this.deferred = null; this.emit({ canPrompt: false }); // El evento solo puede usarse una vez.
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") this.emit({ installed: true });
    return outcome;
  }
}

let shared: PwaController | null = null;
/** Instancia única del navegador; null durante el prerender. */
export function browserPwa(): PwaController | null {
  if (typeof window === "undefined") return null;
  shared ??= new PwaController({
    window, navigator: navigator as PwaEnvironment["navigator"], secure: window.isSecureContext,
    standalone: () => window.matchMedia("(display-mode: standalone)").matches,
    register: process.env.NODE_ENV === "production",
  });
  return shared;
}
