/// <reference types="node" />
/// <reference types="express" />

declare global {
    namespace NodeJS {
        interface ProcessEnv {
            APP_KEY: string;
            APP_PORT: string;
            TRUST_PROXY: string;
            [key: string]: string | undefined;
        }
    }

    namespace Express {
        interface Locals {
            nonce: string;
        }
    }
}

// Este export vacío es necesario para que TypeScript trate este archivo como un módulo
export {};
