/**
 * NewsArticle Model
 *
 * Represents a raw news article fetched from external sources.
 * This is the basic building block before summarization.
 */

import { NewsArticle as NewsArticleContract } from '../contracts/internal-api';

export class NewsArticle implements NewsArticleContract {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  content: string;
  language: 'ko' | 'en';
  category?: string;

  constructor(data: NewsArticleContract) {
    this.id = data.id;
    this.title = data.title;
    this.source = data.source;
    this.url = data.url;
    this.publishedAt = data.publishedAt;
    this.content = data.content;
    this.language = data.language;
    this.category = data.category;
  }

  /**
   * Validate the article has required fields
   */
  isValid(): boolean {
    return (
      Boolean(this.id?.trim()) &&
      Boolean(this.title?.trim()) &&
      Boolean(this.source?.trim()) &&
      Boolean(this.url?.trim()) &&
      Boolean(this.content?.trim()) &&
      ['ko', 'en'].includes(this.language)
    );
  }

  /**
   * Get a preview of the article content
   */
  getPreview(maxLength: number = 100): string {
    return (
      this.content.substring(0, maxLength).trim() + (this.content.length > maxLength ? '...' : '')
    );
  }

  /**
   * Convert to JSON for logging/storage
   */
  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      title: this.title,
      source: this.source,
      url: this.url,
      publishedAt: this.publishedAt,
      content: this.getPreview(50),
      language: this.language,
      category: this.category,
    };
  }
}
