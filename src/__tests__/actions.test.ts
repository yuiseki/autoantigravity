import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as actions from '../actions.js';
import { CDPClient } from '../cdp.js';

// Mock the CDPClient class
vi.mock('../cdp.js', () => {
    return {
        CDPClient: vi.fn().mockImplementation(function () {
            return {
                evaluate: vi.fn(),
                connect: vi.fn().mockResolvedValue(undefined),
                close: vi.fn(),
                send: vi.fn(),
            };
        })
    };
});

describe('actions.ts', () => {
    let mockClient: any;

    beforeEach(() => {
        vi.clearAllMocks();
        mockClient = new CDPClient();
    });

    describe('switchModel', () => {
        it('should return true when model switch is successful', async () => {
            mockClient.evaluate.mockResolvedValue(true);
            const result = await actions.switchModel(mockClient, 'GPT-4');
            expect(result).toBe(true);
            expect(mockClient.evaluate).toHaveBeenCalledWith(expect.stringContaining('GPT-4'));
        });

        it('should return false when model switch fails', async () => {
            mockClient.evaluate.mockResolvedValue(false);
            const result = await actions.switchModel(mockClient, 'NonExistent');
            expect(result).toBe(false);
        });
    });

    describe('switchMode', () => {
        it('should return true when mode switch is successful', async () => {
            mockClient.evaluate.mockResolvedValue(true);
            const result = await actions.switchMode(mockClient, 'Fast');
            expect(result).toBe(true);
            expect(mockClient.evaluate).toHaveBeenCalledWith(expect.stringContaining('fast'));
        });

        it('should return false when mode switch fails', async () => {
            mockClient.evaluate.mockResolvedValue(false);
            const result = await actions.switchMode(mockClient, 'Unknown');
            expect(result).toBe(false);
        });
    });

    describe('injectText', () => {
        it('should return true when text injection is successful', async () => {
            mockClient.evaluate.mockResolvedValue(true);
            const result = await actions.injectText(mockClient, 'Test message');
            expect(result).toBe(true);
            expect(mockClient.evaluate).toHaveBeenCalledWith(expect.stringContaining('Test message'));
        });

        it('should return false when text injection fails', async () => {
            mockClient.evaluate.mockResolvedValue(false);
            const result = await actions.injectText(mockClient, 'Test');
            expect(result).toBe(false);
        });
    });

    describe('submitChat', () => {
        it('should return true when submit is successful', async () => {
            mockClient.evaluate.mockResolvedValue(true);
            const result = await actions.submitChat(mockClient);
            expect(result).toBe(true);
            expect(mockClient.evaluate).toHaveBeenCalled();
        });

        it('should return false when submit fails', async () => {
            mockClient.evaluate.mockResolvedValue(false);
            const result = await actions.submitChat(mockClient);
            expect(result).toBe(false);
        });
    });

    describe('readLastResponse', () => {
        it('should return the response text', async () => {
            const expectedResponse = 'Hello, I am Antigravity.';
            mockClient.evaluate.mockResolvedValue(expectedResponse);
            const result = await actions.readLastResponse(mockClient);
            expect(result).toBe(expectedResponse);
            expect(mockClient.evaluate).toHaveBeenCalled();
        });

        it('should return an empty string if no response is found', async () => {
            mockClient.evaluate.mockResolvedValue('');
            const result = await actions.readLastResponse(mockClient);
            expect(result).toBe('');
        });
    });
});
