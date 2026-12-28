'use client';
import {useEffect, useRef} from 'react';
import {BRAND} from '../brand';

type Tool = {name: string; description: string; inputSchema: object; annotations: object; execute: (input: unknown) => object};
type ModelContext = {registerTool?: (tool: Tool, options: {signal: AbortSignal}) => unknown};

// Lets an assistant built into the browser open the questionnaire for the student. It never submits an answer.
export function useQuestionnaireTool(open: () => void) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const context = (document as Document & {modelContext?: ModelContext}).modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    try {
      Promise.resolve(context.registerTool({
        name: 'start_college_questionnaire',
        description: `Open the ${BRAND.short} college questionnaire at the current step. Does not submit answers.`,
        inputSchema: {type: 'object', properties: {}, additionalProperties: false},
        annotations: {readOnlyHint: false},
        execute(input) {
          if (!input || typeof input !== 'object' || Object.keys(input).length) throw new Error('Expected an empty object');
          latest.current();
          return {screen: 'questionnaire'};
        },
      }, {signal: controller.signal})).catch(() => {});
    } catch {
      // The browser has another version of this feature.
    }
    return () => controller.abort();
  }, []);
}
