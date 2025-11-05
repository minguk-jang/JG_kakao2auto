/**
 * News Aggregator Service
 *
 * Fetches Korean and international economic news from multiple sources.
 * Handles news collection, validation, and deduplication.
 */

import crypto from 'crypto';
import { NewsArticle as NewsArticleContract, NewsAPIResponse } from '../contracts/internal-api';
import { NEWS_CONFIG, VALIDATION_RULES } from '../config/constants';
import { logger } from '../utils/logger';
import { retryWithBackoff } from '../utils/retryLogic';
import { createServiceError } from '../utils/errorHandler';

export class NewsAggregator {
  private newsApiKey: string;
  private newsApiBaseUrl = 'https://newsapi.org/v2';

  constructor(newsApiKey: string) {
    this.newsApiKey = newsApiKey;
  }

  /**
   * Aggregate news from Korean and international sources
   */
  async aggregateNews(): Promise<{
    korean: NewsArticleContract[];
    international: NewsArticleContract[];
  }> {
    logger.info('Starting news aggregation', {
      maxArticles: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
      categories: NEWS_CONFIG.CATEGORIES,
    });

    try {
      const [korean, international] = await Promise.all([
        this.fetchKoreanNews(),
        this.fetchInternationalNews(),
      ]);

      logger.info('News aggregation completed', {
        koreanArticles: korean.length,
        internationalArticles: international.length,
      });

      return { korean, international };
    } catch (error) {
      logger.error('News aggregation failed', error as Error);
      throw createServiceError(error, 'News aggregation');
    }
  }

  /**
   * Fetch Korean economic news
   */
  private async fetchKoreanNews(): Promise<NewsArticleContract[]> {
    logger.debug('Fetching Korean economic news');

    try {
      const query = '경제 AND (주식 OR 환율 OR 통화 OR 기업)';
      const result = await retryWithBackoff(
        () =>
          this.fetchFromNewsAPI({
            q: query,
            language: 'ko',
            sortBy: 'publishedAt',
            pageSize: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
          }),
        {},
        'Korean news fetch'
      );

      return result.success && result.data
        ? this.validateAndProcessArticles(result.data, 'ko')
        : [];
    } catch (error) {
      logger.warn('Failed to fetch Korean news, continuing with empty list');
      return [];
    }
  }

  /**
   * Fetch international economic news
   */
  private async fetchInternationalNews(): Promise<NewsArticleContract[]> {
    logger.debug('Fetching international economic news');

    try {
      const query = 'business OR economy OR stocks OR currency OR commodities';
      const result = await retryWithBackoff(
        () =>
          this.fetchFromNewsAPI({
            q: query,
            language: 'en',
            sortBy: 'publishedAt',
            pageSize: NEWS_CONFIG.ARTICLES_PER_SUMMARY,
          }),
        {},
        'International news fetch'
      );

      return result.success && result.data
        ? this.validateAndProcessArticles(result.data, 'en')
        : [];
    } catch (error) {
      logger.warn('Failed to fetch international news, continuing with empty list');
      return [];
    }
  }

  /**
   * Fetch articles from NewsAPI
   */
  private async fetchFromNewsAPI(params: {
    q: string;
    language: string;
    sortBy: string;
    pageSize: number;
  }): Promise<any[]> {
    const url = new URL(`${this.newsApiBaseUrl}/everything`);
    url.searchParams.append('q', params.q);
    url.searchParams.append('language', params.language);
    url.searchParams.append('sortBy', params.sortBy);
    url.searchParams.append('pageSize', params.pageSize.toString());
    url.searchParams.append('apiKey', this.newsApiKey);

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'DailyNewsBot/1.0',
      },
    });

    if (!response.ok) {
      const error = new Error(`NewsAPI returned ${response.status}`);
      throw createServiceError(error, 'NewsAPI call');
    }

    const data = (await response.json()) as NewsAPIResponse;

    if (data.status !== 'ok') {
      throw createServiceError(new Error(data.status), 'NewsAPI status');
    }

    return data.articles || [];
  }

  /**
   * Validate and process articles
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
        // Check article age
        const publishedAt = new Date(article.publishedAt);
        if (now.getTime() - publishedAt.getTime() > maxAge) {
          logger.debug('Skipping old article');
          continue;
        }

        // Validate required fields
        if (!article.title || !article.url || !article.content) {
          logger.debug('Skipping article with missing fields');
          continue;
        }

        // Validate URL format
        if (!this.isValidUrl(article.url)) {
          logger.debug('Skipping article with invalid URL');
          continue;
        }

        // Create NewsArticle
        const newsArticle: NewsArticleContract = {
          id: this.generateArticleId(article.url),
          title: article.title.trim(),
          source: article.source?.name || 'Unknown',
          url: article.url.trim(),
          publishedAt: article.publishedAt,
          content: (article.content || article.description || '').trim(),
          language,
          category: this.categorizeArticle(article.title, article.description),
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
    if (content.includes('기업') || content.includes('company') || content.includes('business'))
      return 'business';
    if (content.includes('원유') || content.includes('유가') || content.includes('commodit'))
      return 'commodities';

    return 'business';
  }
}
