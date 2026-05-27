import pino, { type LoggerOptions } from "pino";

const isTTY = process.stdout.isTTY ?? false;
const level = process.env.BPT_LOG_LEVEL ?? "info";

const options: LoggerOptions = isTTY
  ? {
      level,
      transport: {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "HH:MM:ss" },
      },
    }
  : { level };

export const logger = pino(options);

export type Logger = typeof logger;
