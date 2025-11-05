/**
 * Summarizer Service
 *
 * Summarizes news articles to Korean text using Google Gemini API.
 * Handles API calls, retry logic, and output validation.
 */

import {
  NewsArticle as NewsArticleContract,
  SummaryArticle,
  GeminiResponse,
} from '../contracts/internal-api';
import { SUMMARY_CONFIG } from '../config/constants';
import { logger } from '../utils/logger';
import { retryWithBackoff } from '../utils/retryLogic';
import { createServiceError } from '../utils/errorHandler';

export class Summarizer {
  private geminiApiKey: string;
  private geminiBaseUrl =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

  constructor(geminiApiKey: string) {
    this.geminiApiKey = geminiApiKey;
  }

  /**
   * Summarize a single article
   */
  async summarizeArticle(article: NewsArticleContract): Promise<SummaryArticle> {
    logger.debug('Summarizing article', { articleId: article.id });

    try {
      const result = await retryWithBackoff(
        () => this.callGeminiAPI(article),
        {},
        `Summarize article ${article.id}`
      );

      if (!result.success || !result.data) {
        throw result.error || new Error('Unknown error');
      }

      const summary = result.data;

      // Validate summary length
      if (!this.isValidSummary(summary)) {
        throw new Error(`Summary length invalid: ${summary.length}`);
      }

      const summaryArticle: SummaryArticle = {
        originalArticle: article,
        summary,
        summaryLanguage: 'ko',
        summarizedAt: new Date().toISOString(),
      };

      logger.debug('Article summarized successfully', {
        articleId: article.id,
        summaryLength: summary.length,
      });

      return summaryArticle;
    } catch (error) {
      logger.error('Failed to summarize article', error as Error);
      throw createServiceError(error, 'Summarize article');
    }
  }

  /**
   * Summarize multiple articles
   */
  async summarizeMultiple(articles: NewsArticleContract[]): Promise<SummaryArticle[]> {
    logger.info('Summarizing multiple articles', { count: articles.length });

    const summaries: SummaryArticle[] = [];
    const errors: Array<{ articleId: string; error: Error }> = [];

    for (const article of articles) {
      try {
        const summary = await this.summarizeArticle(article);
        summaries.push(summary);
      } catch (error) {
        logger.warn('Failed to summarize individual article, continuing', {
          articleId: article.id,
          errorMsg: (error as any)?.message || String(error),
        });
        errors.push({ articleId: article.id, error: error as Error });
      }
    }

    if (summaries.length === 0) {
      throw createServiceError(
        new Error('No articles were successfully summarized'),
        'Summarize multiple articles'
      );
    }

    logger.info('Multiple articles summarized', {
      successful: summaries.length,
      failed: errors.length,
    });

    return summaries;
  }

  /**
   * Call Gemini API to generate summary
   */
  private async callGeminiAPI(article: NewsArticleContract): Promise<string> {
    const prompt = this.buildPrompt(article);

    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: prompt,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: SUMMARY_CONFIG.GEMINI_TEMPERATURE,
        maxOutputTokens: SUMMARY_CONFIG.GEMINI_MAX_OUTPUT_TOKENS,
      },
    };

    const url = `${this.geminiBaseUrl}?key=${this.geminiApiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = new Error(`Gemini API returned ${response.status}`);
      throw createServiceError(error, 'Gemini API call');
    }

    const data = (await response.json()) as GeminiResponse;

    if (!data.candidates || data.candidates.length === 0) {
      throw createServiceError(new Error('Empty response from Gemini API'), 'Gemini API');
    }

    const candidate = data.candidates?.[0];
    const textPart = candidate?.content?.parts?.[0];
    const text = textPart?.text;

    if (!text) {
      throw createServiceError(new Error('Invalid Gemini response or empty summary'), 'Gemini API');
    }

    const summary = text.trim();
    return summary;
  }

  /**
   * Build prompt for Gemini API
   */
  private buildPrompt(article: NewsArticleContract): string {
    const language = article.language === 'ko' ? '한국어' : '영어';

    return `다음 뉴스 기사를 정확하고 명확하게 요약해주세요.

제목: ${article.title}
원문 언어: ${language}
원문 내용: ${article.content}

요구사항:
1. 한국어로 요약하세요
2. 50자 이상 150자 이하로 작성하세요
3. 가장 중요한 정보만 포함하세요
4. 명확하고 이해하기 쉽게 작성하세요

요약:`;
  }

  /**
   * Validate summary length
   */
  private isValidSummary(summary: string): boolean {
    const length = summary.length;
    return (
      length >= SUMMARY_CONFIG.MIN_SUMMARY_LENGTH && length <= SUMMARY_CONFIG.MAX_SUMMARY_LENGTH
    );
  }
}
