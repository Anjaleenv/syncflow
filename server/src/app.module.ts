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

@Module({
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
export class AppModule {}
