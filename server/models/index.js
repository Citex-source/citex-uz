// Central model registry — defines all associations
import Article from './Article.js'
import ArticleAuthor from './ArticleAuthor.js'
import ArticleKeyword from './ArticleKeyword.js'
import ArticleContent from './ArticleContent.js'
import ArticleSource from './ArticleSource.js'
import ArticleRelatedCategory from './ArticleRelatedCategory.js'
import Journal from './Journal.js'
import Category from './Category.js'
import Author from './Author.js'
import User from './User.js'
import Subscription from './Subscription.js'
import ActivityLog from './ActivityLog.js'
import BlogPost from './BlogPost.js'
import Organization from './Organization.js'
import Page from './Page.js'
import Settings from './Settings.js'
import Chat from './Chat.js'
import ChatMessage from './ChatMessage.js'
import PaymeTransaction from './PaymeTransaction.js'
import PaymentTransaction from './PaymentTransaction.js'
import Subscriber from './Subscriber.js'
import Ticket from './Ticket.js'
import TicketMessage from './TicketMessage.js'
import AlertSubscription from './AlertSubscription.js'
import ScholarlyWork from './ScholarlyWork.js'
import ScholarlyFulltext from './ScholarlyFulltext.js'
import ScholarlyChunk from './ScholarlyChunk.js'
import ScholarlyIngestRun from './ScholarlyIngestRun.js'
import RetrievalEvent from './RetrievalEvent.js'
import UsageLog from './UsageLog.js'

// Article → child tables
Article.hasMany(ArticleAuthor, { foreignKey: 'articleId', onDelete: 'CASCADE' })
ArticleAuthor.belongsTo(Article, { foreignKey: 'articleId' })

Article.hasMany(ArticleKeyword, { foreignKey: 'articleId', onDelete: 'CASCADE' })
ArticleKeyword.belongsTo(Article, { foreignKey: 'articleId' })

Article.hasMany(ArticleContent, { foreignKey: 'articleId', onDelete: 'CASCADE' })
ArticleContent.belongsTo(Article, { foreignKey: 'articleId' })

Article.hasMany(ArticleSource, { foreignKey: 'articleId', onDelete: 'CASCADE' })
ArticleSource.belongsTo(Article, { foreignKey: 'articleId' })

Article.hasMany(ArticleRelatedCategory, { foreignKey: 'articleId', onDelete: 'CASCADE' })
ArticleRelatedCategory.belongsTo(Article, { foreignKey: 'articleId' })

// Journal → Category
Journal.belongsTo(Category, { foreignKey: 'categoryId' })
Category.hasMany(Journal, { foreignKey: 'categoryId', onDelete: 'SET NULL' })

// Article → Journal
Article.belongsTo(Journal, { foreignKey: 'journalId' })
Journal.hasMany(Article, { foreignKey: 'journalId', onDelete: 'SET NULL' })

// Article → Category
Article.belongsTo(Category, { foreignKey: 'categoryId' })
Category.hasMany(Article, { foreignKey: 'categoryId', onDelete: 'SET NULL' })

// Subscription → User
Subscription.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(Subscription, { foreignKey: 'userId', onDelete: 'CASCADE' })

// ActivityLog → User
ActivityLog.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(ActivityLog, { foreignKey: 'userId', onDelete: 'CASCADE' })

// PaymeTransaction → User
PaymeTransaction.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(PaymeTransaction, { foreignKey: 'userId', onDelete: 'CASCADE' })

// Chat → ChatMessage
Chat.hasMany(ChatMessage, { foreignKey: 'chatId', onDelete: 'CASCADE' })
ChatMessage.belongsTo(Chat, { foreignKey: 'chatId' })
Chat.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(Chat, { foreignKey: 'userId', onDelete: 'CASCADE' })

// Ticket → User
Ticket.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(Ticket, { foreignKey: 'userId', onDelete: 'CASCADE' })

// TicketMessage → Ticket
Ticket.hasMany(TicketMessage, { foreignKey: 'ticketId', onDelete: 'CASCADE' })
TicketMessage.belongsTo(Ticket, { foreignKey: 'ticketId' })

// TicketMessage → User
TicketMessage.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(TicketMessage, { foreignKey: 'userId', onDelete: 'CASCADE' })

// AlertSubscription → User
AlertSubscription.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(AlertSubscription, { foreignKey: 'userId', onDelete: 'CASCADE' })

// ScholarlyWork → ScholarlyFulltext, ScholarlyChunk (same SQLite DB, define associations)
ScholarlyWork.hasMany(ScholarlyFulltext, { foreignKey: 'workId', onDelete: 'CASCADE' })
ScholarlyFulltext.belongsTo(ScholarlyWork, { foreignKey: 'workId' })
ScholarlyWork.hasMany(ScholarlyChunk, { foreignKey: 'workId', onDelete: 'CASCADE' })
ScholarlyChunk.belongsTo(ScholarlyWork, { foreignKey: 'workId' })
ScholarlyChunk.belongsTo(ScholarlyFulltext, { foreignKey: 'fulltextId' })

// Note: RetrievalEvent is in SQLite — no cross-DB associations with Chat/User

export {
  Article, ArticleAuthor, ArticleKeyword, ArticleContent, ArticleSource, ArticleRelatedCategory,
  Journal, Category, Author, User, Subscription, ActivityLog, BlogPost, Organization, Page, Settings,
  Chat, ChatMessage, PaymeTransaction, Subscriber, Ticket, TicketMessage, AlertSubscription,
  ScholarlyWork, ScholarlyFulltext, ScholarlyChunk, ScholarlyIngestRun, RetrievalEvent,
  UsageLog,
}

UsageLog.belongsTo(User, { foreignKey: 'userId' })
User.hasMany(UsageLog, { foreignKey: 'userId', onDelete: 'CASCADE' })
