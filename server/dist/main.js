import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
async function bootstrap() {
    if (existsSync('.env'))
        process.loadEnvFile('.env');
    const app = await NestFactory.create(AppModule);
    app.enableShutdownHooks();
    app.enableCors({
        origin: '*',
    });
    await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
//# sourceMappingURL=main.js.map