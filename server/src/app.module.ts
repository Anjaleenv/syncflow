import { StorageService } from './storage.service.js';
import { MeetingsController } from './meetings.controller.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { BoardGateway } from './board/board.gateway.js';

@Module({
  imports: [],
  controllers: [AppController, MeetingsController],
  providers: [AppService, BoardGateway, StorageService],
})
export class AppModule {}
