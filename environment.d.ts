export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NEXT_PUBLIC_BACKEND_URL?: string;
      MIRO_BACKEND_PORT?: string;
      MIRO_DATA_DIR?: string;
      NEXT_TELEMETRY_DISABLED?: string;
    }
  }
}
