import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import type { ScheduledMeeting } from './storage.service.js';

@Controller('meetings')
export class MeetingsController {
  constructor(private readonly storage: StorageService) {}

  @Get()
  list() {
    return this.storage.listMeetings();
  }

  @Post()
  create(@Body() meeting: ScheduledMeeting) {
    return this.storage.saveMeeting(meeting);
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.storage.deleteMeeting(id);
  }
}
