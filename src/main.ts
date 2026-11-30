import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app';

bootstrapApplication(AppComponent, appConfig)
  .then(() => {
    if ('serviceWorker' in navigator && typeof window !== 'undefined') {
      const registerWorker = () => {
        navigator.serviceWorker.register('/sw.js').catch((err: unknown) => {
          console.warn('Service Worker registration skipped:', err);
        });
      };

      if (document.readyState === 'complete') {
        registerWorker();
      } else {
        window.addEventListener('load', registerWorker, { once: true });
      }
    }
  })
  .catch((err: unknown) => console.error(err));
