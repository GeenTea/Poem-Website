import { Module } from '@nestjs/common';
import { PoemsController } from './poems.controller';
import { PoemsService } from './poems.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ModerationModule } from 'src/moderation/moderation.module';

@Module({
  controllers: [PoemsController],
  providers: [PoemsService],
  // ModerationModule — журнал: скрытие/удаление чужого стиха модератором записывается туда
  imports: [PrismaModule, ModerationModule],
})
export class PoemsModule {}
