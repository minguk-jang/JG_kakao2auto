/**
 * KakaoTalk Client Service
 *
 * Sends formatted news messages to users via KakaoTalk REST API.
 * Handles message formatting, delivery, error handling, and retry logic with error classification.
 */

import { DailySummary as DailySummaryContract, KakaoTalkResponse, ServiceError } from '../contracts/internal-api';
import { KAKAO_TALK_CONFIG, MESSAGE_TEMPLATE } from '../config/constants';
import { logger } from '../utils/logger';
import { retryWithBackoff } from '../utils/retryLogic';
import { createServiceError, classifyHttpStatus, isRetryableError } from '../utils/errorHandler';

export interface DeliveryResult {
  success: boolean;
  requestId?: string;
  duration: number;
  attempt: number;
  error?: ServiceError;
}

export class KakaoTalkClient {
  private kakaoTalkApiKey: string;
  private kakaoTalkUserId: string;
  private kakaoTalkApiUrl: string;
  private maxRetries = 3;

  constructor(kakaoTalkApiKey: string, kakaoTalkUserId: string) {
    this.kakaoTalkApiKey = kakaoTalkApiKey;
    this.kakaoTalkUserId = kakaoTalkUserId;
    this.kakaoTalkApiUrl = `${KAKAO_TALK_CONFIG.BASE_URL}${KAKAO_TALK_CONFIG.ENDPOINT}`;
  }

  /**
   * Send daily news summary to user with retry logic and error classification
   */
  async sendDailySummary(summary: DailySummaryContract): Promise<DeliveryResult> {
    const startTime = Date.now();

    logger.info('Sending daily news summary to KakaoTalk', {
      summaryId: summary.id,
      date: summary.date,
    });

    try {
      const message = this.formatMessage(summary);

      // Validate message size
      if (message.length > KAKAO_TALK_CONFIG.MAX_MESSAGE_LENGTH) {
        const error = new Error(
          `Message exceeds ${KAKAO_TALK_CONFIG.MAX_MESSAGE_LENGTH} character limit: ${message.length}`
        );
        throw createServiceError(error, 'Message validation');
      }

      const result = await retryWithBackoff(
        () => this.sendMessage(message),
        {},
        `Send daily summary ${summary.id}`
      );

      if (!result.success || !result.data) {
        throw result.error || new Error('Unknown error');
      }

      const duration = Date.now() - startTime;

      logger.info('Daily summary sent successfully', {
        summaryId: summary.id,
        duration,
        attempts: result.attempts,
      });

      return {
        success: true,
        requestId: result.data.requestId,
        duration,
        attempt: result.attempts,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      const serviceError = error instanceof Error && (error as any).retryable !== undefined
        ? (error as ServiceError)
        : createServiceError(error, 'Send daily summary');

      logger.error('Failed to send daily summary', error as Error, {
        summaryId: summary.id,
        duration,
        retryable: serviceError.retryable,
        errorCode: serviceError.code,
      });

      return {
        success: false,
        duration,
        attempt: 3, // Already retried by retryWithBackoff
        error: serviceError,
      };
    }
  }

  /**
   * Format daily summary into KakaoTalk message
   */
  private formatMessage(summary: DailySummaryContract): string {
    const header = `${MESSAGE_TEMPLATE.HEADER_EMOJI} 일일 경제뉴스 요약\n`;
    const dateInfo = `📅 ${summary.date}\n\n`;

    const articlesText = summary.articles
      .map((article, index) => {
        const categoryEmoji = this.getCategoryEmoji(article.originalArticle.category);
        const title = article.originalArticle.title;
        const summaryText = article.summary;
        const source = article.originalArticle.source;

        return `${index + 1}. ${categoryEmoji} ${title}\n${summaryText}\n🔗 ${source}\n`;
      })
      .join('\n');

    const footer = `\n\n✨ 이 뉴스는 AI가 요약한 내용입니다.`;

    return header + dateInfo + articlesText + footer;
  }

  /**
   * Get emoji for category
   */
  private getCategoryEmoji(category?: string): string {
    switch (category) {
      case 'stocks':
        return '📈';
      case 'forex':
        return '💱';
      case 'commodities':
        return '🛢️';
      case 'business':
      default:
        return '💼';
    }
  }

  /**
   * Send message via KakaoTalk API
   */
  private async sendMessage(message: string): Promise<{ success: boolean; requestId?: string }> {
    const payload = {
      user_id: this.kakaoTalkUserId,
      message: message,
      template_id: null,
    };

    const response = await fetch(this.kakaoTalkApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.kakaoTalkApiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = new Error(`KakaoTalk API returned ${response.status}`);
      throw createServiceError(error, 'KakaoTalk API call');
    }

    const data = (await response.json()) as KakaoTalkResponse;

    if (data.result_code !== 0) {
      const error = new Error(`KakaoTalk API error: ${data.msg}`);
      throw createServiceError(error, 'KakaoTalk API');
    }

    return {
      success: true,
      requestId: data.request_id,
    };
  }
}
