/// <reference types="vite/client" />
import type { SnagMediaAPI } from '@shared/types';

declare global {
  interface Window {
    snagmedia: SnagMediaAPI;
  }
}
