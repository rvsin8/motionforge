import {defineConfig,devices} from '@playwright/test';
const baseURL=process.env.MF_BASE_URL??'http://127.0.0.1:4173';
export default defineConfig({
  workers:1,testDir:'./browser-tests',fullyParallel:false,timeout:60000,
  use:{baseURL,viewport:{width:1440,height:1000},trace:'retain-on-failure',launchOptions:{...(process.env.MF_CHROMIUM?{executablePath:process.env.MF_CHROMIUM}:{}),args:process.env.MF_SINGLE_PROCESS==='1'?['--no-zygote','--single-process',...(process.env.MF_RENDERER==='unavailable'?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])]:process.env.MF_RENDERER==='unavailable'?['--disable-webgl','--disable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}},{name:'webkit',use:{...devices['Desktop Safari'],launchOptions:{}}},{name:'firefox',use:{...devices['Desktop Firefox'],launchOptions:{}}}],
  webServer:process.env.MF_BASE_URL?undefined:{command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:baseURL,reuseExistingServer:!process.env.CI,timeout:60000},
});
