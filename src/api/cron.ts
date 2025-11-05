/**
 * Vercel Cron Endpoint
 *
 * Scheduled to run daily at 8 AM KST (23:00 UTC previous day)
 * Orchestrates the entire news aggregation, summarization, and delivery flow.
 */

import { VercelRequest, VercelResponse } from '@vercel/node';
import { getEnvConfig } from '../utils/envConfig';
import { logger } from '../utils/logger';
import { NewsAggregator } from '../services/newsAggregator';
import { Summarizer } from '../services/summarizer';
import { KakaoTalkClient } from '../services/kakaoTalkClient';
import { DeliverySummary } from '../models/DeliverySummary';
import { TIMING_CONFIG } from '../config/constants';

export default async (req: VercelRequest, res: VercelResponse) => {
  const startTime = Date.now();
  const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  logger.info('Cron job started', {
    executionId,
    timestamp: new Date().toISOString(),
    timezone: 'KST',
  });

  try {
    // Verify cron job authenticity
    if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET || ''}`) {
      logger.warn('Unauthorized cron request', { executionId });
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        executionId,
        duration: Date.now() - startTime,
      });
    }

    // Load configuration
    const envConfig = getEnvConfig();

    // Initialize services
    const naverClientId = process.env.NAVER_CLIENT_ID;
    const naverClientSecret = process.env.NAVER_CLIENT_SECRET;
    if (!naverClientId || !naverClientSecret) {
      throw new Error('NAVER_CLIENT_ID and NAVER_CLIENT_SECRET are required');
    }
    const newsAggregator = new NewsAggregator(naverClientId, naverClientSecret);
    const summarizer = new Summarizer(envConfig.geminiApiKey);
    const kakaoTalkUserId = process.env.KAKAO_TALK_USER_ID;
    if (!kakaoTalkUserId) {
      throw new Error('KAKAO_TALK_USER_ID is not set');
    }
    const kakaoTalkClient = new KakaoTalkClient(envConfig.kakaoTalkApiKey, kakaoTalkUserId);

    // Step 1: Aggregate news
    logger.info('Step 1: Aggregating news', { executionId });
    let korean: any[] = [];
    let international: any[] = [];

    try {
      const aggregated = await newsAggregator.aggregateNews();
      korean = aggregated.korean;
      international = aggregated.international;
    } catch (error) {
      logger.warn('News aggregation step failed, attempting partial recovery', {
        executionId,
        errorMsg: (error as Error).message,
      });
      // Continue with empty arrays - services already handle partial results
    }

    const allArticles = [...korean, ...international];
    logger.info('News aggregation step complete', {
      executionId,
      koreanArticles: korean.length,
      internationalArticles: international.length,
      totalArticles: allArticles.length,
    });

    if (allArticles.length === 0) {
      logger.warn('No articles found after aggregation, skipping delivery', { executionId });
      return res.status(200).json({
        success: false,
        status: 'no_articles',
        message: 'No articles found',
        executionId,
        duration: Date.now() - startTime,
      });
    }

    // Step 2: Summarize articles
    logger.info('Step 2: Summarizing articles', { executionId, count: allArticles.length });
    let summaryArticles: any[] = [];
    let summarizationErrors = 0;

    try {
      summaryArticles = await summarizer.summarizeMultiple(allArticles);
    } catch (error) {
      logger.warn('Summarization step failed', {
        executionId,
        errorMsg: (error as Error).message,
      });
      // Continue - we might have partial results or will handle failure below
      summarizationErrors++;
    }

    logger.info('Summarization step complete', {
      executionId,
      successful: summaryArticles.length,
      failed: allArticles.length - summaryArticles.length,
    });

    if (summaryArticles.length === 0) {
      logger.warn('No articles were successfully summarized, aborting delivery', {
        executionId,
      });
      return res.status(200).json({
        success: false,
        status: 'summarization_failed',
        message: 'No articles were successfully summarized',
        executionId,
        articlesProcessed: allArticles.length,
        duration: Date.now() - startTime,
      });
    }

    // Step 3: Create delivery summary
    logger.info('Step 3: Creating delivery summary', {
      executionId,
      articleCount: summaryArticles.length,
    });

    const today = getKoreaDate();
    const deliverySummary = new DeliverySummary({
      date: today,
      articles: summaryArticles,
    });

    // Validate summary
    if (!deliverySummary.isValid()) {
      logger.warn('Delivery summary validation failed', {
        executionId,
        summaryId: deliverySummary.id,
      });
      throw new Error('Delivery summary validation failed');
    }

    logger.info('Delivery summary created successfully', {
      executionId,
      summaryId: deliverySummary.id,
      articleCount: summaryArticles.length,
      messageSize: deliverySummary.estimateMessageSize(),
    });

    // Step 4: Send message
    logger.info('Step 4: Sending message via KakaoTalk', {
      executionId,
      summaryId: deliverySummary.id,
    });

    const sendResult = await kakaoTalkClient.sendDailySummary(deliverySummary);

    if (sendResult.success) {
      deliverySummary.markDelivered();
      logger.info('Cron job completed successfully', {
        executionId,
        summaryId: deliverySummary.id,
        requestId: sendResult.requestId,
        attempt: sendResult.attempt,
        duration: Date.now() - startTime,
      });

      return res.status(200).json({
        success: true,
        status: 'success',
        summaryId: deliverySummary.id,
        articleCount: summaryArticles.length,
        articlesFetched: allArticles.length,
        requestId: sendResult.requestId,
        executionId,
        deliveryAttempt: sendResult.attempt,
        duration: Date.now() - startTime,
      });
    } else {
      // Delivery failed
      deliverySummary.markFailed(sendResult.error?.message || 'Unknown delivery error');

      logger.warn('Cron job completed with delivery failure', {
        executionId,
        summaryId: deliverySummary.id,
        errorCode: sendResult.error?.code,
        retryable: sendResult.error?.retryable,
        duration: Date.now() - startTime,
      });

      return res.status(200).json({
        success: false,
        status: 'delivery_failed',
        summaryId: deliverySummary.id,
        articleCount: summaryArticles.length,
        articlesFetched: allArticles.length,
        errorCode: sendResult.error?.code,
        errorMessage: sendResult.error?.message,
        retryable: sendResult.error?.retryable,
        executionId,
        deliveryAttempt: sendResult.attempt,
        duration: Date.now() - startTime,
      });
    }
  } catch (error) {
    const duration = Date.now() - startTime;

    logger.error('Cron job encountered critical error', error as Error, {
      executionId,
      duration,
    });

    return res.status(500).json({
      success: false,
      status: 'critical_error',
      error: (error as Error).message,
      executionId,
      duration,
    });
  }
};

/**
 * Get today's date in Korea timezone (YYYY-MM-DD)
 */
function getKoreaDate(): string {
  const now = new Date();
  // Korea is UTC+9
  const koreaTime = new Date(now.getTime() + TIMING_CONFIG.TIMEZONE_OFFSET_HOURS * 60 * 60 * 1000);
  const dateStr = koreaTime.toISOString().split('T')[0];
  return dateStr || '2025-11-06';
}
