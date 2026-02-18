import {
    HTTP_METHODS,
    type SwaggerParameter,
    type SwaggerResponse,
    type SwaggerOperation,
    type SwaggerSpec,
} from '../types/swagger';

export interface RouteKey {
    path: string;
    method: string;
}

export interface Change {
    type: 'parameter' | 'response' | 'requestBody' | 'schema' | 'other';
    action: 'added' | 'removed' | 'modified';
    name: string;
    oldValue?: unknown;
    newValue?: unknown;
}

export interface ModifiedRoute extends RouteKey {
    changes: Change[];
}

export interface DiffResult {
    addedRoutes: RouteKey[];
    removedRoutes: RouteKey[];
    modifiedRoutes: ModifiedRoute[];
}

function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if (typeof a !== typeof b) return false;

    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;
        return a.every((item, i) => deepEqual(item, b[i]));
    }

    if (typeof a === 'object' && typeof b === 'object') {
        const aObj = a as Record<string, unknown>;
        const bObj = b as Record<string, unknown>;
        const aKeys = Object.keys(aObj);
        const bKeys = Object.keys(bObj);

        // Check both key counts AND that b contains all of a's keys.
        // This handles the edge case where key sets differ but counts match.
        if (aKeys.length !== bKeys.length) return false;
        return aKeys.every(key => key in bObj && deepEqual(aObj[key], bObj[key]));
    }

    return false;
}

function compareParameters(
    oldParams: SwaggerParameter[] | undefined,
    newParams: SwaggerParameter[] | undefined,
): Change[] {
    const changes: Change[] = [];
    const oldMap = new Map(
        (oldParams || []).map(p => [`${p.name}:${p.in}`, p]),
    );
    const newMap = new Map(
        (newParams || []).map(p => [`${p.name}:${p.in}`, p]),
    );

    for (const [key, param] of newMap) {
        if (!oldMap.has(key)) {
            changes.push({ type: 'parameter', action: 'added', name: param.name, newValue: param });
        } else if (!deepEqual(oldMap.get(key), param)) {
            changes.push({
                type: 'parameter',
                action: 'modified',
                name: param.name,
                oldValue: oldMap.get(key),
                newValue: param,
            });
        }
    }

    for (const [key, param] of oldMap) {
        if (!newMap.has(key)) {
            changes.push({ type: 'parameter', action: 'removed', name: param.name, oldValue: param });
        }
    }

    return changes;
}

function compareResponses(
    oldResponses: Record<string, SwaggerResponse> | undefined,
    newResponses: Record<string, SwaggerResponse> | undefined,
): Change[] {
    const changes: Change[] = [];
    const oldKeys = Object.keys(oldResponses || {});
    const newKeys = Object.keys(newResponses || {});

    for (const key of newKeys) {
        if (!oldKeys.includes(key)) {
            changes.push({
                type: 'response',
                action: 'added',
                name: `Response ${key}`,
                newValue: newResponses![key],
            });
        } else if (!deepEqual(oldResponses![key], newResponses![key])) {
            changes.push({
                type: 'response',
                action: 'modified',
                name: `Response ${key}`,
                oldValue: oldResponses![key],
                newValue: newResponses![key],
            });
        }
    }

    for (const key of oldKeys) {
        if (!newKeys.includes(key)) {
            changes.push({
                type: 'response',
                action: 'removed',
                name: `Response ${key}`,
                oldValue: oldResponses![key],
            });
        }
    }

    return changes;
}

function compareRequestBody(
    oldBody: Record<string, unknown> | undefined,
    newBody: Record<string, unknown> | undefined,
): Change[] {
    const changes: Change[] = [];

    if (!oldBody && newBody) {
        changes.push({ type: 'requestBody', action: 'added', name: 'Request Body', newValue: newBody });
    } else if (oldBody && !newBody) {
        changes.push({ type: 'requestBody', action: 'removed', name: 'Request Body', oldValue: oldBody });
    } else if (oldBody && newBody && !deepEqual(oldBody, newBody)) {
        changes.push({
            type: 'requestBody',
            action: 'modified',
            name: 'Request Body',
            oldValue: oldBody,
            newValue: newBody,
        });
    }

    return changes;
}

function compareOperations(oldOp: SwaggerOperation, newOp: SwaggerOperation): Change[] {
    const changes: Change[] = [];

    changes.push(...compareParameters(oldOp.parameters, newOp.parameters));
    changes.push(...compareResponses(oldOp.responses, newOp.responses));
    changes.push(...compareRequestBody(oldOp.requestBody, newOp.requestBody));

    for (const field of ['summary', 'description', 'operationId', 'deprecated'] as const) {
        if (!deepEqual(oldOp[field], newOp[field])) {
            changes.push({
                type: 'other',
                action: 'modified',
                name: field,
                oldValue: oldOp[field],
                newValue: newOp[field],
            });
        }
    }

    if (!deepEqual(oldOp.tags, newOp.tags)) {
        changes.push({
            type: 'other',
            action: 'modified',
            name: 'tags',
            oldValue: oldOp.tags,
            newValue: newOp.tags,
        });
    }

    return changes;
}

export function computeDiff(oldSpec: SwaggerSpec, newSpec: SwaggerSpec): DiffResult {
    const result: DiffResult = {
        addedRoutes: [],
        removedRoutes: [],
        modifiedRoutes: [],
    };

    const oldPaths = oldSpec.paths || {};
    const newPaths = newSpec.paths || {};
    const allPaths = new Set([...Object.keys(oldPaths), ...Object.keys(newPaths)]);

    for (const path of allPaths) {
        const oldPathItem = oldPaths[path] || {};
        const newPathItem = newPaths[path] || {};

        for (const method of HTTP_METHODS) {
            const oldOp = oldPathItem[method];
            const newOp = newPathItem[method];

            if (!oldOp && newOp) {
                result.addedRoutes.push({ path, method });
            } else if (oldOp && !newOp) {
                result.removedRoutes.push({ path, method });
            } else if (oldOp && newOp && !deepEqual(oldOp, newOp)) {
                const changes = compareOperations(oldOp, newOp);
                if (changes.length > 0) {
                    result.modifiedRoutes.push({ path, method, changes });
                }
            }
        }
    }

    return result;
}
