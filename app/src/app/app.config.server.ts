import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { readSiteFile } from './site/server-reader';
import { SITE_FILE_READER } from './site/site-data.service';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: SITE_FILE_READER, useValue: readSiteFile },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
