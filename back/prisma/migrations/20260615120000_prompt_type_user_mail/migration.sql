-- AlterEnum : nouveau type de prompt USER_MAIL (mail de relance commercial)
ALTER TYPE "PromptType" ADD VALUE 'USER_MAIL';

-- activeUserMailPromptId sera initialisé par le seed (prompt USER_MAIL par défaut)
