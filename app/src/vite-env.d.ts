/// <reference types="vite/client" />

import type React from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'lord-icon': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        trigger?: string;
        loading?: string;
        colors?: string;
        state?: string;
        stroke?: string;
        target?: string;
      };
    }
  }
}

export {};
