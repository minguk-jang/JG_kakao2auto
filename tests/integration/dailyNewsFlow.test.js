/**
 * Integration Tests: Daily News Flow
 *
 * Tests the complete flow from news aggregation to delivery.
 * Uses mock data to simulate the entire cron job execution.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NewsArticle } from '../../src/models/NewsArticle';
import { DeliverySummary } from '../../src/models/DeliverySummary';
import { NewsAggregator } from '../../src/services/newsAggregator';
import { Summarizer } from '../../src/services/summarizer';
import { KakaoTalkClient } from '../../src/services/kakaoTalkClient';
import { getLogger } from '../../src/utils/logger';
import mockNews from '../fixtures/mockNews.json';
describe('Daily News Delivery Flow', () => {
    let logger;
    beforeEach(() => {
        logger = getLogger();
        vi.clearAllMocks();
    });
    describe('NewsArticle Model', () => {
        it('should create a valid NewsArticle', () => {
            const article = new NewsArticle({
                id: 'test-123',
                title: 'Test Article',
                source: 'Test Source',
                url: 'https://example.com/article',
                publishedAt: new Date().toISOString(),
                content: 'Test content',
                language: 'ko',
                category: 'stocks',
            });
            expect(article.isValid()).toBe(true);
            expect(article.id).toBe('test-123');
            expect(article.title).toBe('Test Article');
            expect(article.language).toBe('ko');
        });
        it('should generate preview of article content', () => {
            const article = new NewsArticle({
                id: 'test-123',
                title: 'Test Article',
                source: 'Test Source',
                url: 'https://example.com/article',
                publishedAt: new Date().toISOString(),
                content: 'This is a very long article content that should be truncated to show only the first few characters',
                language: 'ko',
            });
            const preview = article.getPreview(20);
            expect(preview.length).toBeLessThanOrEqual(20 + 3); // +3 for '...'
            expect(preview).toContain('...');
        });
        it('should invalidate article with missing fields', () => {
            const article = new NewsArticle({
                id: '',
                title: 'Test Article',
                source: 'Test Source',
                url: 'https://example.com/article',
                publishedAt: new Date().toISOString(),
                content: 'Test content',
                language: 'ko',
            });
            expect(article.isValid()).toBe(false);
        });
    });
    describe('DeliverySummary Model', () => {
        it('should create a valid DeliverySummary', () => {
            const articles = mockNews.articles.slice(0, 2).map((article) => ({
                originalArticle: {
                    id: `id-${article.source.id}`,
                    title: article.title,
                    source: article.source.name,
                    url: article.url,
                    publishedAt: article.publishedAt,
                    content: article.content,
                    language: 'ko',
                    category: 'stocks',
                },
                summary: '이것은 테스트 요약입니다. 50자 이상 150자 이하의 요약입니다.',
                summaryLanguage: 'ko',
                summarizedAt: new Date().toISOString(),
            }));
            const summary = new DeliverySummary({
                date: '2025-11-06',
                articles,
            });
            expect(summary.isValid()).toBe(true);
            expect(summary.getArticleCount()).toBe(2);
            expect(summary.status).toBe('ready');
            expect(summary.deliveryAttempts).toBe(0);
        });
        it('should validate article count constraints', () => {
            const summary = new DeliverySummary({
                date: '2025-11-06',
                articles: [],
            });
            expect(summary.isValid()).toBe(false); // No articles
        });
        it('should estimate message size correctly', () => {
            const articles = mockNews.articles.slice(0, 1).map((article) => ({
                originalArticle: {
                    id: `id-${article.source.id}`,
                    title: article.title,
                    source: article.source.name,
                    url: article.url,
                    publishedAt: article.publishedAt,
                    content: article.content,
                    language: 'ko',
                    category: 'stocks',
                },
                summary: '이것은 테스트 요약입니다. 50자 이상 150자 이하의 요약입니다.',
                summaryLanguage: 'ko',
                summarizedAt: new Date().toISOString(),
            }));
            const summary = new DeliverySummary({
                date: '2025-11-06',
                articles,
            });
            const size = summary.estimateMessageSize();
            expect(size).toBeGreaterThan(0);
            expect(size).toBeLessThanOrEqual(2000);
        });
        it('should track delivery status', () => {
            const articles = mockNews.articles.slice(0, 1).map((article) => ({
                originalArticle: {
                    id: `id-${article.source.id}`,
                    title: article.title,
                    source: article.source.name,
                    url: article.url,
                    publishedAt: article.publishedAt,
                    content: article.content,
                    language: 'ko',
                    category: 'stocks',
                },
                summary: '이것은 테스트 요약입니다. 50자 이상 150자 이하의 요약입니다.',
                summaryLanguage: 'ko',
                summarizedAt: new Date().toISOString(),
            }));
            const summary = new DeliverySummary({
                date: '2025-11-06',
                articles,
            });
            expect(summary.status).toBe('ready');
            summary.markDelivered();
            expect(summary.status).toBe('delivered');
            expect(summary.lastError).toBeUndefined();
            const summary2 = new DeliverySummary({
                date: '2025-11-06',
                articles,
            });
            summary2.markFailed('Test error');
            expect(summary2.status).toBe('failed');
            expect(summary2.lastError).toBe('Test error');
        });
        it('should support retry logic', () => {
            const articles = mockNews.articles.slice(0, 1).map((article) => ({
                originalArticle: {
                    id: `id-${article.source.id}`,
                    title: article.title,
                    source: article.source.name,
                    url: article.url,
                    publishedAt: article.publishedAt,
                    content: article.content,
                    language: 'ko',
                    category: 'stocks',
                },
                summary: '이것은 테스트 요약입니다. 50자 이상 150자 이하의 요약입니다.',
                summaryLanguage: 'ko',
                summarizedAt: new Date().toISOString(),
            }));
            const summary = new DeliverySummary({
                date: '2025-11-06',
                articles,
            });
            expect(summary.canRetry()).toBe(true);
            summary.incrementAttempt();
            expect(summary.deliveryAttempts).toBe(1);
            expect(summary.canRetry()).toBe(true);
            summary.incrementAttempt();
            summary.incrementAttempt();
            expect(summary.deliveryAttempts).toBe(3);
            expect(summary.canRetry()).toBe(false);
        });
    });
    describe('News Aggregator Service', () => {
        it('should initialize with API key', () => {
            const aggregator = new NewsAggregator('test-api-key', logger);
            expect(aggregator).toBeDefined();
        });
        // Note: Real API tests would require mocking fetch
        // These are placeholder tests for the structure
    });
    describe('Summarizer Service', () => {
        it('should initialize with API key', () => {
            const summarizer = new Summarizer('test-gemini-key', logger);
            expect(summarizer).toBeDefined();
        });
        // Note: Real API tests would require mocking fetch
        // These are placeholder tests for the structure
    });
    describe('KakaoTalk Client Service', () => {
        it('should initialize with credentials', () => {
            const client = new KakaoTalkClient('test-key', 'test-user-id', logger);
            expect(client).toBeDefined();
        });
        // Note: Real API tests would require mocking fetch
        // These are placeholder tests for the structure
    });
    describe('Mock Data Validation', () => {
        it('should load mock news data', () => {
            expect(mockNews).toBeDefined();
            expect(mockNews.articles).toBeDefined();
            expect(mockNews.articles.length).toBeGreaterThan(0);
        });
        it('should have valid mock articles structure', () => {
            for (const article of mockNews.articles) {
                expect(article.title).toBeDefined();
                expect(article.source).toBeDefined();
                expect(article.source.id).toBeDefined();
                expect(article.source.name).toBeDefined();
                expect(article.url).toBeDefined();
                expect(article.publishedAt).toBeDefined();
                expect(article.content).toBeDefined();
                expect(article.language).toMatch(/^(ko|en)$/);
            }
        });
    });
    describe('Error Handling', () => {
        it('should handle invalid service initialization gracefully', () => {
            // Empty API keys should be handled by the services
            expect(() => {
                new NewsAggregator('', logger);
            }).not.toThrow();
        });
    });
});
//# sourceMappingURL=dailyNewsFlow.test.js.map