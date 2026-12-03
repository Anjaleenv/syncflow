var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { ChatController } from './chat.controller.js';
import { AccessEvents } from './access-events.service.js';
import { AuthService } from './auth.service.js';
import { MailService } from './mail.service.js';
import { WorkspacesService } from './workspaces.service.js';
import { WorkspacesController } from './workspaces.controller.js';
import { AuthController } from './auth.controller.js';
import { StorageService } from './storage.service.js';
import { MeetingsController } from './meetings.controller.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { BoardGateway } from './board/board.gateway.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [],
        controllers: [
            ChatController,
            WorkspacesController,
            AuthController,
            AppController,
            MeetingsController,
        ],
        providers: [
            AccessEvents,
            AuthService,
            MailService,
            WorkspacesService,
            AppService,
            BoardGateway,
            StorageService,
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map