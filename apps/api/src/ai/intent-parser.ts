import type { GenerativeModel } from '@google/generative-ai';
import type { ParsedIntent, IntentType, IntentEntity } from '@repo-gen/types';

const INTENT_SYSTEM_PROMPT = `You are an intent parser for a code generation system. Analyze the user's prompt and identify:
1. The primary intent (what they want to do)
2. Key entities (component names, page names, file paths, features, styles)

Respond ONLY with valid JSON (no markdown, no code blocks):
{
  "type": "CREATE_PAGE" | "CREATE_COMPONENT" | "MODIFY_EXISTING" | "ADD_FEATURE" | "FIX_ERROR" | "REFACTOR" | "DELETE" | "UNKNOWN",
  "confidence": 0.0-1.0,
  "entities": [
    {
      "type": "component_name" | "page_name" | "file_path" | "feature" | "style",
      "value": "extracted value",
      "start": 0,
      "end": 0
    }
  ],
  "summary": "Brief description of what the user wants"
}`;

export class IntentParser {
    private model: GenerativeModel;

    constructor(model: GenerativeModel) {
        this.model = model;
    }

    /**
     * Parse user prompt to extract intent
     */
    async parse(prompt: string): Promise<ParsedIntent> {
        try {
            const result = await this.model.generateContent([
                { text: INTENT_SYSTEM_PROMPT },
                { text: `User prompt: ${prompt}` },
            ]);

            const response = result.response;
            const content = response.text();

            if (!content) {
                throw new Error('No response from AI');
            }

            // Clean up response (remove markdown code blocks if present)
            const cleanedContent = content
                .replace(/```json\n?/g, '')
                .replace(/```\n?/g, '')
                .trim();

            const parsed = JSON.parse(cleanedContent);

            return {
                type: this.validateIntentType(parsed.type),
                confidence: Math.min(1, Math.max(0, parsed.confidence || 0.5)),
                entities: this.validateEntities(parsed.entities || []),
                originalPrompt: prompt,
            };
        } catch (error) {
            console.error('Intent parsing failed:', error);

            // Fallback: Simple keyword-based parsing
            return this.fallbackParse(prompt);
        }
    }

    /**
     * Fallback parsing using keywords
     */
    private fallbackParse(prompt: string): ParsedIntent {
        const lowerPrompt = prompt.toLowerCase();

        let type: IntentType = 'UNKNOWN';
        let confidence = 0.3;

        if (lowerPrompt.includes('tạo trang') || lowerPrompt.includes('create page') || lowerPrompt.includes('new page')) {
            type = 'CREATE_PAGE';
            confidence = 0.7;
        } else if (lowerPrompt.includes('tạo component') || lowerPrompt.includes('create component') || lowerPrompt.includes('new component')) {
            type = 'CREATE_COMPONENT';
            confidence = 0.7;
        } else if (lowerPrompt.includes('sửa') || lowerPrompt.includes('modify') || lowerPrompt.includes('update') || lowerPrompt.includes('change')) {
            type = 'MODIFY_EXISTING';
            confidence = 0.6;
        } else if (lowerPrompt.includes('thêm') || lowerPrompt.includes('add')) {
            type = 'ADD_FEATURE';
            confidence = 0.6;
        } else if (lowerPrompt.includes('fix') || lowerPrompt.includes('error') || lowerPrompt.includes('bug') || lowerPrompt.includes('lỗi')) {
            type = 'FIX_ERROR';
            confidence = 0.6;
        } else if (lowerPrompt.includes('xóa') || lowerPrompt.includes('delete') || lowerPrompt.includes('remove')) {
            type = 'DELETE';
            confidence = 0.7;
        } else if (lowerPrompt.includes('refactor') || lowerPrompt.includes('clean') || lowerPrompt.includes('restructure')) {
            type = 'REFACTOR';
            confidence = 0.6;
        }

        // Extract potential entity names (capitalized words, quoted strings)
        const entities: IntentEntity[] = [];

        // Find quoted strings
        const quotedMatches = prompt.matchAll(/["']([^"']+)["']/g);
        for (const match of quotedMatches) {
            entities.push({
                type: 'feature',
                value: match[1],
                start: match.index!,
                end: match.index! + match[0].length,
            });
        }

        // Find PascalCase words (likely component names)
        const pascalMatches = prompt.matchAll(/\b([A-Z][a-z]+(?:[A-Z][a-z]+)+)\b/g);
        for (const match of pascalMatches) {
            entities.push({
                type: 'component_name',
                value: match[1],
                start: match.index!,
                end: match.index! + match[0].length,
            });
        }

        return {
            type,
            confidence,
            entities,
            originalPrompt: prompt,
        };
    }

    /**
     * Validate intent type
     */
    private validateIntentType(type: string): IntentType {
        const validTypes: IntentType[] = [
            'CREATE_PAGE',
            'CREATE_COMPONENT',
            'MODIFY_EXISTING',
            'ADD_FEATURE',
            'FIX_ERROR',
            'REFACTOR',
            'DELETE',
            'UNKNOWN',
        ];

        return validTypes.includes(type as IntentType) ? (type as IntentType) : 'UNKNOWN';
    }

    /**
     * Validate entities array
     */
    private validateEntities(entities: unknown[]): IntentEntity[] {
        if (!Array.isArray(entities)) return [];

        return entities
            .filter((e): e is IntentEntity =>
                typeof e === 'object' &&
                e !== null &&
                'type' in e &&
                'value' in e
            )
            .map(e => ({
                type: e.type,
                value: String(e.value),
                start: typeof e.start === 'number' ? e.start : 0,
                end: typeof e.end === 'number' ? e.end : 0,
            }));
    }
}
