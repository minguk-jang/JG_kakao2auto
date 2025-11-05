/**
 * DeliverySummary Model
 *
 * Represents a complete daily news summary ready for delivery.
 * Contains multiple summarized articles with delivery tracking.
 */

import { v4 as uuidv4 } from 'uuid';
import { DailySummary as DailySummaryContract, SummaryArticle } from '../contracts/internal-api';

export class DeliverySummary implements DailySummaryContract {
  id: string;
  date: string; // YYYY-MM-DD (KST)
  articles: SummaryArticle[];
  createdAt: string;
  messagePreview: string;
  status: 'ready' | 'delivered' | 'failed';
  deliveryAttempts: number;
  lastError?: string;

  constructor(data: Partial<DailySummaryContract> & { date: string; articles: SummaryArticle[] }) {
    this.id = data.id || uuidv4();
    this.date = data.date;
    this.articles = data.articles;
    this.createdAt = data.createdAt || new Date().toISOString();
    this.messagePreview = data.messagePreview || this.generatePreview();
    this.status = data.status || 'ready';
    this.deliveryAttempts = data.deliveryAttempts || 0;
    this.lastError = data.lastError;
  }

  /**
   * Generate message preview from articles
   */
  private generatePreview(): string {
    if (this.articles.length === 0) {
      return '';
    }

    const previews = this.articles
      .map((article) => `• ${article.originalArticle.title}`)
      .join('\n');

    return `📰 ${this.date} 경제뉴스 요약\n\n${previews}`;
  }

  /**
   * Check if delivery can be attempted
   */
  canRetry(): boolean {
    return this.status !== 'delivered' && this.deliveryAttempts < 3;
  }

  /**
   * Increment delivery attempts
   */
  incrementAttempt(): void {
    this.deliveryAttempts += 1;
  }

  /**
   * Mark as delivered
   */
  markDelivered(): void {
    this.status = 'delivered';
    this.lastError = undefined;
  }

  /**
   * Mark as failed with error message
   */
  markFailed(error: string): void {
    this.status = 'failed';
    this.lastError = error;
  }

  /**
   * Validate the summary has required fields
   */
  isValid(): boolean {
    return (
      Boolean(this.id?.trim()) &&
      Boolean(this.date?.trim()) &&
      this.articles.length > 0 &&
      this.articles.length <= 5 &&
      this.articles.every(
        (article) => article.summary?.length >= 50 && article.summary?.length <= 150
      )
    );
  }

  /**
   * Get article count
   */
  getArticleCount(): number {
    return this.articles.length;
  }

  /**
   * Estimate message character count
   */
  estimateMessageSize(): number {
    const header = '🌍 일일 경제뉴스 요약\n\n'.length;
    const articlesSize = this.articles.reduce((total, article) => {
      return (
        total +
        article.originalArticle.title.length +
        article.summary.length +
        article.originalArticle.url.length +
        10
      ); // 10 for separators
    }, 0);

    return header + articlesSize;
  }

  /**
   * Check if message fits within KakaoTalk limit (2000 chars)
   */
  fitsMessageLimit(): boolean {
    return this.estimateMessageSize() <= 2000;
  }

  /**
   * Convert to JSON for logging/storage
   */
  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      date: this.date,
      articleCount: this.getArticleCount(),
      createdAt: this.createdAt,
      status: this.status,
      deliveryAttempts: this.deliveryAttempts,
      messageSize: this.estimateMessageSize(),
      lastError: this.lastError,
    };
  }
}
