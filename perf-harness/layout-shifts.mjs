async function resolveSelector(cdp, backendNodeId) {
  let objectId;
  try {
    ({ object: { objectId } } = await cdp.send("DOM.resolveNode", { backendNodeId }));
    if (!objectId) return null;
    const { result } = await cdp.send("Runtime.callFunctionOn", {
      objectId,
      returnByValue: true,
      functionDeclaration: function () {
        const path = [];
        let node = this.nodeType === 1 ? this : this.parentElement;
        for (; node; node = node.parentElement) {
          let index = 1;
          for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
            if (sibling.localName === node.localName) index++;
          }
          path.unshift(CSS.escape(node.localName) + ":nth-of-type(" + index + ")");
        }
        return path.join(" > ") || null;
      }.toString(),
    });
    return result.value ?? null;
  } catch {
    return null;
  } finally {
    if (objectId) await cdp.send("Runtime.releaseObject", { objectId }).catch(() => {});
  }
}

export async function collectLayoutShifts(artifacts, audit, cdp) {
  const shifts = artifacts.Trace.traceEvents.filter(event => event.name === "LayoutShift");
  const selectors = new Map((artifacts.TraceElements ?? [])
    .filter(element => element.node?.selector)
    .map(({ nodeId, node }) => [nodeId, node.selector]));
  const ids = new Set(shifts.flatMap(event => (event.args?.data?.impacted_nodes ?? []).map(node => node.node_id)));
  for (const id of ids) {
    if (id && !selectors.has(id)) selectors.set(id, await resolveSelector(cdp, id));
  }
  return {
    events: shifts.map(event => {
      const data = event.args?.data;
      return {
        timestampUs: event.ts,
        score: data?.weighted_score_delta ?? data?.score ?? null,
        hadRecentInput: data?.had_recent_input ?? null,
        isMainFrame: data?.is_main_frame ?? null,
        affectedNodes: (data?.impacted_nodes ?? []).map(node => ({
          selector: selectors.get(node.node_id) ?? null,
          previousRect: node.old_rect ?? null,
          currentRect: node.new_rect ?? null,
        })),
      };
    }),
    audit: (audit?.details?.items ?? []).map(item => ({
      score: item.score,
      selector: item.node?.selector ?? null,
      possibleCauses: (item.subItems?.items ?? []).map(({ cause, extra }) => ({
        cause,
        selector: extra?.type === "node" ? extra.selector ?? null : null,
      })),
    })),
  };
}
