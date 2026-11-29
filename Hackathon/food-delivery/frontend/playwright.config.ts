import { defineConfig } from '@playwright/test'

/**
 * Browser tests. `npm run e2e` starts its own backend (in-memory H2 with the demo data, so no MySQL and no real credentials are involved)
 * and the Vite dev server, then drives a real browser. It uses the Edge or Chrome already installed on the machine (PW_CHANNEL, default
 * msedge), so nothing is downloaded.
 *
 * If you already have the backend on :8101 and the front end on :5101 running, they are reused (`reuseExistingServer`).
 */
const windows = process.platform === 'win32'
const mvn = windows ? 'mvnw.cmd' : './mvnw'
const backendArgs = [
  '--spring.datasource.url=jdbc:h2:mem:e2e;DB_CLOSE_DELAY=-1',
  '--spring.datasource.driver-class-name=org.h2.Driver',
  '--spring.datasource.username=sa',
  '--spring.datasource.password=',
  '--spring.jpa.hibernate.ddl-auto=create-drop',
  '--app.jwt.secret=e2e-only-secret-e2e-only-secret-e2e-only-0000',
  '--app.seed.enabled=true',
].join(' ')

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5101',
    channel: process.env.PW_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `${mvn} -q -o spring-boot:run -Dspring-boot.run.useTestClasspath=true "-Dspring-boot.run.arguments=${backendArgs}"`,
      cwd: '../backend',
      url: 'http://localhost:8101/api/health',
      timeout: 240_000,
      reuseExistingServer: true,
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5101',
      timeout: 60_000,
      reuseExistingServer: true,
    },
  ],
})
