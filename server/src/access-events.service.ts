import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
@Injectable()
export class AccessEvents extends EventEmitter {
  workspace(id: string) {
    this.emit('workspace', id);
  }
  account(email: string) {
    this.emit('account', email);
  }
  session(key: string) {
    this.emit('session', key);
  }
}
