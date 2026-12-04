import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationsService } from 'src/notifications/notifications.service';
import { CreateCommentDto } from './dto/create-comments.dto';
import { UpdateCommentDto } from './dto/update-comments.dto';

@Injectable()
export class CommentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly notifications: NotificationsService,
    ) {}

    async create(poemId: string, sub: string, dto: CreateCommentDto){
        const poem = await this.prisma.poem.findUnique({
            select: { id: true, authorId: true },
            where: { 
                id: poemId,
                status: 'PUBLISHED'
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        let parentAuthorId: string | null = null;

        if(dto.parentId){
            const parent = await this.prisma.comment.findUnique({
                where: {
                    id: dto.parentId,
                },
                select: {
                    id: true,
                    poemId: true,
                    parentId: true,
                    authorId: true,
                }
            })

            if(!parent || parent.poemId !== poemId){
                throw new NotFoundException(`Parent comment with id ${dto.parentId} not found`);
            }

            if(parent.parentId){
                throw new BadRequestException(`Cannot reply to a comment that is already a reply`);
            }

            parentAuthorId = parent.authorId;
        }

        const comment = await this.prisma.comment.create({
            data: {
                content: dto.content,
                parentId: dto.parentId,
                poemId: poem.id,
                authorId:sub
            }
        })

        // Ответ — автору родительского комментария, обычный комментарий — автору стиха
        await this.notifications.notify({
            type: parentAuthorId ? 'COMMENT_REPLY' : 'POEM_COMMENT',
            recipientId: parentAuthorId ?? poem.authorId,
            actorId: sub,
            poemId: poem.id,
            commentId: comment.id,
        })

        return comment;
    }

    async delete(commentId: string, sub: string, poemId: string){
        const poem = await this.prisma.poem.findUnique({
            where: { 
                id: poemId,
                status: 'PUBLISHED'
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        const user = await this.prisma.user.findUnique({
            where: {
                id: sub
            },
            select: {
                role: true
            }
        })

        if(!user){
            throw new NotFoundException(`User with id ${sub} not found`);
        }

        const comment = await this.prisma.comment.findUnique({
            where: { 
                id: commentId,
                poemId: poemId
            }
        })

        if(!comment){
            throw new NotFoundException(`Comment with id ${commentId} not found`);
        }

        const canModerate = user.role === 'ADMIN' || user.role === 'MODERATOR';

        if(!canModerate && comment.authorId !== sub){
            throw new ForbiddenException(`You are not authorized to delete this comment`);
        }

        return this.prisma.comment.delete({
            where: { 
                id: commentId,
                poemId: poemId
            }
        })
    }

    async update(commentId: string, sub: string, poemId: string, dto: UpdateCommentDto){
        const poem = await this.prisma.poem.findUnique({
            where: { 
                id: poemId,
                status: 'PUBLISHED'
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        const comment = await this.prisma.comment.findUnique({
            where: {
                id: commentId,
                poemId: poemId
            }
        })

        if(!comment){
            throw new NotFoundException(`Comment with id ${commentId} not found`);
        }

        if(comment.authorId !== sub){
            throw new ForbiddenException(`You are not authorized to update this comment`);
        }

        return this.prisma.comment.update({
            where: {
                id: commentId,
                poemId: poemId
            },
            data: {
                content: dto.content,
                isEdited: true
            }
        })
    }

    async findAll(poemId: string, page = 1, limit = 10){
        const safePage = Math.max(page, 1);
        const safeLimit = Math.min(Math.max(limit, 1), 50)


        const poem = await this.prisma.poem.findUnique({
            where: {
                id: poemId,
                status: 'PUBLISHED',
                author: { bannedAt: null },
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        return this.prisma.comment.findMany({
            where:{
                poemId: poemId,
                parentId: null,
                // Комментарии забаненных скрыты (данные не трогаем — разбан всё вернёт)
                author: { bannedAt: null },
            },
            include: {
                author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
                _count: { select: { replies: { where: { author: { bannedAt: null } } } } },
            },
            orderBy: {
                createdAt: 'desc'
            },
            skip: (safePage - 1) * safeLimit,
            take: safeLimit
        })
    }

    async findById(commentId: string, poemId: string){
        const poem = await this.prisma.poem.findUnique({
            where: {
                id: poemId,
                status: 'PUBLISHED',
                author: { bannedAt: null },
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        const comment = await this.prisma.comment.findUnique({
            where: {
                id: commentId,
                poemId: poemId
            }
        })

        if(!comment){
            throw new NotFoundException(`Comment with id ${commentId} not found`);
        }

        return comment;
    }

    async findReplies(commentId: string, poemId: string){
        const poem = await this.prisma.poem.findUnique({
            where: {
                id: poemId,
                status: 'PUBLISHED',
                author: { bannedAt: null },
            }
        })

        if(!poem){
            throw new NotFoundException(`Poem with id ${poemId} not found`);
        }

        return this.prisma.comment.findMany({
            where: {
                parentId: commentId,
                poemId: poemId,
                author: { bannedAt: null },
            },
            include: {
                author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
                _count: { select: { replies: { where: { author: { bannedAt: null } } } } },
            },
            orderBy: {
                createdAt: 'desc'
            }
        })
    }
}