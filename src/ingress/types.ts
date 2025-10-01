export type MessagePayload = unknown; // validated later

export type HandlerFn = (payload: any) => Promise<void> | void;
export type AckFn = () => Promise<void> | void;

export interface IIngress {
  // Begins listening and invokes handler for each payload; caller must call ack() after successful handling
  start(handler: HandlerFn, ack: AckFn): Promise<void>;
  // Gracefully stops listening
  stop(): Promise<void>;
}