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

  logger.info('Cron job started', {
    timestamp: new Date().toISOString(),
    timezone: 'KST',
  });

  try {
    // Verify cron job authenticity
    if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET || ''}`) {
      logger.warn('Unauthorized cron request');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Load configuration
    const envConfig = getEnvConfig();

    // Initialize services
    const newsAggregator = new NewsAggregator(envConfig.newsApiKey!);
    const summarizer = new Summarizer(envConfig.geminiApiKey);
    const kakaoTalkUserId = process.env.KAKAO_TALK_USER_ID;
    if (!kakaoTalkUserId) {
      throw new Error('KAKAO_TALK_USER_ID is not set');
    }
    const kakaoTalkClient = new KakaoTalkClient(envConfig.kakaoTalkApiKey, kakaoTalkUserId);

    // Step 1: Aggregate news
    logger.info('Step 1: Aggregating news');
    const { korean, international } = await newsAggregator.aggregateNews();

    const allArticles = [...korean, ...international];
    logger.info('News aggregation complete', {
      koreanArticles: korean.length,
      internationalArticles: international.length,
      totalArticles: allArticles.length,
    });

    if (allArticles.length === 0) {
      logger.warn('No articles found, skipping delivery');
      return res.status(200).json({
        success: false,
        message: 'No articles found',
        duration: Date.now() - startTime,
      });
    }

    // Step 2: Summarize articles
    logger.info('Step 2: Summarizing articles', { count: allArticles.length });
    const summaryArticles = await summarizer.summarizeMultiple(allArticles);

    logger.info('Summarization complete', {
      successful: summaryArticles.length,
      failed: allArticles.length - summaryArticles.length,
    });

    if (summaryArticles.length === 0) {
      logger.warn('No articles were summarized, skipping delivery');
      return res.status(200).json({
        success: false,
        message: 'No articles were successfully summarized',
        duration: Date.now() - startTime,
      });
    }

    // Step 3: Create delivery summary
    logger.info('Step 3: Creating delivery summary');
    const today = getKoreaDate();
    const deliverySummary = new DeliverySummary({
      date: today,
      articles: summaryArticles,
    });

    // Validate summary
    if (!deliverySummary.isValid()) {
      throw new Error('Delivery summary validation failed');
    }

    logger.info('Delivery summary created', {
      summaryId: deliverySummary.id,
      articleCount: summaryArticles.length,
      messageSize: deliverySummary.estimateMessageSize(),
    });

    // Step 4: Send message
    logger.info('Step 4: Sending message via KakaoTalk');
    const sendResult = await kakaoTalkClient.sendDailySummary(deliverySummary);

    deliverySummary.markDelivered();

    logger.info('Cron job completed successfully', {
      summaryId: deliverySummary.id,
      requestId: sendResult.requestId,
      duration: Date.now() - startTime,
    });

    return res.status(200).json({
      success: true,
      summaryId: deliverySummary.id,
      articleCount: summaryArticles.length,
      requestId: sendResult.requestId,
      duration: Date.now() - startTime,
    });
  } catch (error) {
    const duration = Date.now() - startTime;

    logger.error('Cron job failed', error as Error, {
      duration,
    });

    // Return 500 for retryable errors, 400 for others
    const statusCode = (error as any).retryable ? 500 : 400;

    return res.status(statusCode).json({
      success: false,
      error: (error as Error).message,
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
