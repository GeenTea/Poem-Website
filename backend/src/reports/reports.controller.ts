import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import type { RequestWithUser } from 'src/auth/types/request-with-user';
import { AuthGuard } from 'src/auth/guards/auth.guards';
import { CreateReportDto } from './dto/create-reports.dto';
import { GetReportsQueryDto } from './dto/get-reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { RolesGuard } from 'src/auth/guards/roles.guards';
import { Roles } from 'src/auth/decorators/roles.decorator';


@Controller('reports')
export class ReportsController {
    constructor(private readonly reportsService: ReportsService) {}

    @Post()
    @UseGuards(AuthGuard)
    createReport(
        @Body() dto: CreateReportDto,
        @Req() req: RequestWithUser
    ) {
        return this.reportsService.createReport(dto, req.user.sub);
    }

    // ?status=open|resolved&type=COMMENT|POEM|USER&page=&limit= → { items, total, page, limit }
    @Get()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'MODERATOR')
    getReports(
        @Query() query: GetReportsQueryDto
    ){
        return this.reportsService.getReports(query);
    }

    @Get(':id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'MODERATOR')
    getReportById(
        @Param('id') id: string
    ){
        return this.reportsService.getReportById(id);
    }

    // Разбор жалобы: { action: 'DISMISS' | 'REMOVE_CONTENT' | 'BAN_USER', note? }
    @Post(':id/resolve')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'MODERATOR')
    resolveReport(
        @Param('id') id: string,
        @Body() dto: ResolveReportDto,
        @Req() req: RequestWithUser
    ){
        return this.reportsService.resolveReport(id, req.user.sub, dto);
    }

    @Delete(':id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles('ADMIN', 'MODERATOR')
    deleteReport(
        @Param('id') id: string
    ){
        return this.reportsService.deleteReport(id);
    }
}
