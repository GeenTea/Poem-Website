import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import type { RequestWithUser } from 'src/auth/types/request-with-user';
import { CreatePoemDto } from './dto/create-poem.dto';
import { UpdatePoemDto } from './dto/update-poem.dto';
import { PoemsService } from './poems.service';
import { OptionalStringQueryPipe } from './optional-string-query.pipe';

// "Author / moderator" rights depend on the specific poem, so they're checked in the service.
// The controller only requires login (AuthGuard) and passes the user id from the token.
@Controller('poems')
export class PoemsController {
  constructor(private readonly poemsService: PoemsService) {}

  @UseGuards(AuthGuard)
  @Post()
  create(@Body() dto: CreatePoemDto, @Req() req: RequestWithUser) {
    return this.poemsService.create(dto, req.user.sub);
  }

  @Get('findall')
  findAll(
    // Pipe: an array param (?q=a&q=b) gives 400, not 500
    @Query('tag', new OptionalStringQueryPipe()) tag?: string,
    @Query('q', new OptionalStringQueryPipe()) q?: string,
    @Query('author', new OptionalStringQueryPipe()) author?: string, // author's username, for the profile page
  ) {
    return this.poemsService.findAll(tag, q, author);
  }

  // Static paths are declared before the :id ones
  @UseGuards(AuthGuard)
  @Get('mine')
  findMine(@Req() req: RequestWithUser) {
    return this.poemsService.findMine(req.user.sub);
  }

  @Get('findPoem/:id')
  findOne(@Param('id') id: string) {
    return this.poemsService.findOne(id);
  }

  @UseGuards(AuthGuard)
  @Get(':id/private')
  findPrivate(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.poemsService.findPrivate(id, req.user.sub);
  }

  @UseGuards(AuthGuard)
  @Patch(':id/hide')
  hide(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.poemsService.hide(id, req.user.sub);
  }

  @UseGuards(AuthGuard)
  @Patch(':id/unhide')
  unhide(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.poemsService.unhide(id, req.user.sub);
  }

  @UseGuards(AuthGuard)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePoemDto,
    @Req() req: RequestWithUser,
  ) {
    return this.poemsService.update(id, dto, req.user.sub);
  }

  @UseGuards(AuthGuard)
  @Delete(':id')
  delete(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.poemsService.delete(id, req.user.sub);
  }
}
