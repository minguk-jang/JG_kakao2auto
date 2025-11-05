/**
 * News Aggregator Service
 *
 * Fetches Korean economic news from Naver News API.
 * Handles news collection, validation, and deduplication.
 */

import crypto from 'crypto';
import { NewsArticle as NewsArticleContract, NaverNewsResponse } from '../contracts/internal-api';
import { NEWS_CONFIG, VALIDATION_RULES } from '../config/constants';
import { logger } from '../utils/logger';
import { retryWithBackoff } from '../utils/retryLogic';
import { createServiceError } from '../utils/errorHandler';

export class NewsAggregator {
  private naverClientId: string;
  private naverClientSecret: string;
  private naverApiBaseUrl = 'https://openapi.naver.com/v1/search/news';

  constructor(naverClientId: string, naverClientSecret: string) {
    this.naverClientId = naverClientId;
    this.naverClientSecret = naverClientSecret;
  }

  /**
   * Aggregate news from Naver News API
   */
  async aggregateNews(): Promise<{
    korean: NewsArticleContract[];
    international: NewsArticleContract[];
  }> {
    logger.info('Starting news aggregation from Naver News API', {
      maxArticles: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
      categories: NEWS_CONFIG.CATEGORIES,
    });

    try {
      const korean = await this.fetchKoreanNews();

      logger.info('News aggregation completed', {
        koreanArticles: korean.length,
        internationalArticles: 0,  // Naver only provides Korean news
      });

      return { korean, international: [] };
    } catch (error) {
      logger.error('News aggregation failed', error as Error);
      throw createServiceError(error, 'News aggregation');
    }
  }

  /**
   * Fetch Korean economic news from Naver News API
   */
  private async fetchKoreanNews(): Promise<NewsArticleContract[]> {
    logger.debug('Fetching Korean economic news from Naver');

    try {
      const query = '경제 뉴스';  // Basic economic news query
      const result = await retryWithBackoff(
        () =>
          this.fetchFromNaverAPI({
            query,
            display: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
            start: 1,
            sort: 'date',  // Sort by recent date
          }),
        {},
        'Korean news fetch from Naver'
      );

      return result.success && result.data
        ? this.validateAndProcessArticles(result.data, 'ko')
        : [];
    } catch (error) {
      logger.warn('Failed to fetch Korean news from Naver, continuing with empty list');
      return [];
    }
  }

  /**
   * Fetch articles from Naver News API
   */
  private async fetchFromNaverAPI(params: {
    query: string;
    display: number;
    start: number;
    sort: string;
  }): Promise<any[]> {
    const url = new URL(this.naverApiBaseUrl);
    url.searchParams.append('query', params.query);
    url.searchParams.append('display', params.display.toString());
    url.searchParams.append('start', params.start.toString());
    url.searchParams.append('sort', params.sort);

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'X-Naver-Client-Id': this.naverClientId,
        'X-Naver-Client-Secret': this.naverClientSecret,
        'User-Agent': 'DailyNewsBot/1.0',
      },
    });

    if (!response.ok) {
      const error = new Error(`Naver News API returned ${response.status}`);
      throw createServiceError(error, 'Naver News API call');
    }

    const data = (await response.json()) as NaverNewsResponse;

    return data.items || [];
  }

  /**
   * Validate and process articles from Naver News API
   */
  private validateAndProcessArticles(
    articles: any[],
    language: 'ko' | 'en'
  ): NewsArticleContract[] {
    const processed: NewsArticleContract[] = [];
    const now = new Date();
    const maxAge = NEWS_CONFIG.MAX_ARTICLE_AGE_HOURS * 60 * 60 * 1000;

    for (const article of articles.slice(0, NEWS_CONFIG.ARTICLES_PER_SUMMARY)) {
      try {
        // Check article age (Naver uses RFC 2822 format)
        const publishedAt = this.parseNaverDate(article.pubDate);
        if (now.getTime() - publishedAt.getTime() > maxAge) {
          logger.debug('Skipping old article');
          continue;
        }

        // Validate required fields
        if (!article.title || !article.originallink || !article.description) {
          logger.debug('Skipping article with missing fields');
          continue;
        }

        // Validate URL format
        if (!this.isValidUrl(article.originallink)) {
          logger.debug('Skipping article with invalid URL');
          continue;
        }

        // Remove HTML tags from title
        const cleanTitle = this.removeHtmlTags(article.title);

        // Create NewsArticle
        const newsArticle: NewsArticleContract = {
          id: this.generateArticleId(article.originallink),
          title: cleanTitle.trim(),
          source: 'Naver News',
          url: article.originallink.trim(),
          publishedAt: publishedAt.toISOString(),
          content: article.description.trim(),
          language,
          category: this.categorizeArticle(cleanTitle, article.description),
        };

        processed.push(newsArticle);
      } catch (error) {
        logger.warn('Error processing article', {
          errorMsg: (error as any)?.message || String(error),
        });
      }
    }

    return processed;
  }

  /**
   * Parse Naver date format (RFC 2822) to JavaScript Date
   * Example: "Mon, 06 Nov 2024 12:00:00 +0900"
   */
  private parseNaverDate(dateString: string): Date {
    return new Date(dateString);
  }

  /**
   * Remove HTML tags from string
   */
  private removeHtmlTags(html: string): string {
    return html.replace(/<[^>]*>/g, '');
  }

  /**
   * Validate URL format
   */
  private isValidUrl(url: string): boolean {
    try {
      return VALIDATION_RULES.URL_PATTERN.test(url);
    } catch {
      return false;
    }
  }

  /**
   * Generate unique article ID based on URL
   */
  private generateArticleId(url: string): string {
    return crypto.createHash('md5').update(url).digest('hex');
  }

  /**
   * Categorize article based on content
   */
  private categorizeArticle(title: string, description?: string): string {
    const content = `${title} ${description || ''}`.toLowerCase();

    if (content.includes('주식') || content.includes('stock')) return 'stocks';
    if (content.includes('환율') || content.includes('currency') || content.includes('forex'))
      return 'forex';
    if (content.includes('원유') || content.includes('유가') || content.includes('commodit'))
      return 'commodities';
    if (content.includes('기업') || content.includes('company') || content.includes('business'))
      return 'business';

    return 'business';
  }
}
