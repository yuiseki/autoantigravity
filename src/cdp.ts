import http from "http";
import WebSocket from "ws";

const CDP_DEBUG =
    process.env.AUTOAG_DEBUG === "1" ||
    process.env.AUTOAG_DEBUG === "true";

function cdpLog(message: string): void {
    if (CDP_DEBUG) {
        // Debug logs go to stderr so stdout can be reserved for command output.
        console.error(message);
    }
}

export interface CDPTarget {
    description: string;
    id: string;
    title: string;
    type: string;
    url: string;
    webSocketDebuggerUrl: string;
}

interface PendingCall {
    resolve: (value: unknown) => void;
    reject: (reason: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}

export class CDPClient {
    private ws: WebSocket | null = null;
    private messageId = 1;
    private pending = new Map<number, PendingCall>();
    private timeout: number;

    constructor(timeoutMs = 30_000) {
        this.timeout = timeoutMs;
    }

    /** Discover all CDP targets on a given port */
    static discoverTargets(port: number): Promise<CDPTarget[]> {
        return new Promise((resolve, reject) => {
            http
                .get(`http://127.0.0.1:${port}/json`, (res) => {
                    let data = "";
                    res.on("data", (chunk) => (data += chunk));
                    res.on("end", () => {
                        try {
                            resolve(JSON.parse(data) as CDPTarget[]);
                        } catch (e) {
                            reject(new Error(`Failed to parse CDP targets: ${e}`));
                        }
                    });
                })
                .on("error", (e) =>
                    reject(new Error(`CDP discovery failed on port ${port}: ${e.message}`))
                );
        });
    }

    /** Connect to a CDP target via its WebSocket URL */
    connect(wsUrl: string): Promise<void> {
        return new Promise((resolve, reject) => {
            this.ws = new WebSocket(wsUrl);
            this.ws.on("open", () => {
                cdpLog(`[CDP] Connected to ${wsUrl}`);
                resolve();
            });
            this.ws.on("message", (raw) => {
                const msg = JSON.parse(raw.toString());
                if (msg.id !== undefined && this.pending.has(msg.id)) {
                    const p = this.pending.get(msg.id)!;
                    clearTimeout(p.timer);
                    this.pending.delete(msg.id);
                    if (msg.error) {
                        p.reject(
                            new Error(`CDP error ${msg.error.code}: ${msg.error.message}`)
                        );
                    } else {
                        p.resolve(msg.result);
                    }
                }
            });
            this.ws.on("error", (err) => {
                console.error(`[CDP] WebSocket error: ${err.message}`);
                reject(err);
            });
            this.ws.on("close", () => {
                cdpLog("[CDP] Disconnected");
                // Reject all pending calls
                for (const [id, p] of this.pending) {
                    clearTimeout(p.timer);
                    p.reject(new Error("WebSocket closed"));
                    this.pending.delete(id);
                }
            });
        });
    }

    /** Send a CDP command and wait for its result */
    send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
        return new Promise((resolve, reject) => {
            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                return reject(new Error("WebSocket not connected"));
            }
            const id = this.messageId++;
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error(`CDP call ${method} (id=${id}) timed out`));
            }, this.timeout);
            this.pending.set(id, { resolve, reject, timer });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    /** Evaluate a JavaScript expression in the target and return the result value */
    async evaluate(expression: string): Promise<unknown> {
        const result = (await this.send("Runtime.evaluate", {
            expression,
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
        })) as { result?: { value?: unknown }; exceptionDetails?: unknown };

        if (result.exceptionDetails) {
            throw new Error(
                `JS exception: ${JSON.stringify(result.exceptionDetails)}`
            );
        }
        return result.result?.value;
    }

    /** Dispatch a native-level key event */
    async dispatchKeyEvent(
        type: "keyDown" | "keyUp",
        options: {
            key: string;
            code: string;
            virtualKeyCode: number;
            nativeVirtualKeyCode?: number;
            modifiers?: number;
        }
    ): Promise<void> {
        const payload: Record<string, unknown> = {
            type,
            key: options.key,
            code: options.code,
            windowsVirtualKeyCode: options.virtualKeyCode,
            nativeVirtualKeyCode:
                options.nativeVirtualKeyCode ?? options.virtualKeyCode,
        };
        if (options.modifiers !== undefined) {
            payload.modifiers = options.modifiers;
        }
        await this.send("Input.dispatchKeyEvent", payload);
    }

    /** Insert text directly into the focused element */
    async insertText(text: string): Promise<void> {
        await this.send("Input.insertText", { text });
    }

    /** Close the WebSocket connection */
    close(): void {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
    }
}
