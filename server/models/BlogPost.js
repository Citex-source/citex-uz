import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const BlogPost = sequelize.define('BlogPost', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  title: { type: DataTypes.STRING(500), allowNull: false },
  titleUz: { type: DataTypes.STRING(500), defaultValue: '' },
  slug: { type: DataTypes.STRING(300), unique: true },
  excerpt: { type: DataTypes.TEXT, allowNull: true },
  excerptUz: { type: DataTypes.TEXT, allowNull: true },
  content: { type: DataTypes.TEXT('long'), allowNull: true },
  contentUz: { type: DataTypes.TEXT('long'), allowNull: true },
  category: { type: DataTypes.STRING(100), defaultValue: 'Новости' },
  categoryUz: { type: DataTypes.STRING(100), defaultValue: 'Yangiliklar' },
  coverImage: { type: DataTypes.STRING(500), defaultValue: '' },
  views: { type: DataTypes.INTEGER, defaultValue: 0 },
  status: { type: DataTypes.ENUM('draft', 'published'), defaultValue: 'draft' },
  author: { type: DataTypes.STRING(255), defaultValue: 'InLibrary' },
}, {
  tableName: 'blog_posts',
  hooks: {
    beforeCreate: (post) => {
      if (!post.slug && post.title) {
        const base = post.title
          .toLowerCase()
          .replace(/[а-яёА-ЯЁ]/g, (ch) => {
            const map = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' }
            return map[ch] || ch
          })
          .replace(/[^\w\s-]/g, '')
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 80)
        post.slug = (base || 'post') + '-' + Date.now().toString(36)
      }
    },
  },
})

BlogPost.prototype.toJSON = function () {
  const values = { ...this.get() }
  values._id = values.id
  return values
}

export default BlogPost
