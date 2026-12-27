---
title: "Why was my AI agent taking a screenshot just to measure a window?"
description: "I asked an agent why Cua was taking so many screenshots on my Mac. Then I asked another one to do something about it."
date: 2026-12-25
tags: ["AI-Agents", "macOS", "Rust"]
---

I use [Cua](https://github.com/trycua/cua) so my agents can use my computer. I noticed it was taking a lot of screenshots during the initialization phase, so I asked an agent to read through the code and tell me what they were all for. Turns out some of them were just to find the width and height of a window.

I thought that was pretty funny. macOS must have a native way to report window sizes, right?

So I asked another agent to change it. It was December 24 and I still had a lot of Claude usage left, so I put Opus to work looking for other things to speed up in Cua.

<figure id="cua-time">
<b>How long did it take to click “Press me”?</b><sup><a href="#click-timing" role="doc-noteref" aria-label="Footnote 1, how I timed it">1</a>, <a href="#click-screenshot" role="doc-noteref" aria-label="Footnote 2, why another screenshot">2</a></sup>
<div class="lane">
<div class="label">Before · Extra screenshot<strong>47.8 ms</strong></div>
<div class="track" style="grid-template-columns:1.108fr 42.693fr 4.048fr 0fr"><span></span><b>42.7 ms</b><span></span></div>
<div class="phases"><span>Setup <b>1.1 ms</b></span><span>Screenshot <b>42.7 ms</b></span><span>Delivery <b>4.0 ms</b></span></div>
</div>
<div class="lane">
<div class="label">After · Use bounds × scale<strong>21.0 ms</strong></div>
<div class="track" style="grid-template-columns:1.359fr 14.065fr 5.534fr 26.891fr"><span></span><b>14.1 ms</b><span></span><em>26.9 ms saved</em></div>
<div class="phases"><span>Setup <b>1.4 ms</b></span><span>Calculate <b>14.1 ms</b></span><span>Delivery <b>5.5 ms</b></span></div>
</div>
</figure>
<style>
#cua-time { container-type: inline-size; max-width: var(--text); margin-block: 2rem; padding: 1.25rem; border-radius: 14px; background: var(--bg-secondary); color: var(--text-primary); font-size: 1rem; line-height: 1.5; }
#cua-time > b { font-size: 1.0625rem; font-weight: 600; letter-spacing: -0.012em; }
#cua-time sup { margin-left: 0.25em; }
#cua-time sup, .click-note sup { font-size: 0.8125rem; }
#cua-time a, .click-note a { color: var(--text-primary); text-decoration: underline 1px var(--accent); text-underline-offset: 0.2em; }
#cua-time a:hover, .click-note a:hover { color: var(--accent); }
#cua-time .lane { margin-top: 1.25rem; font-variant-numeric: tabular-nums; }
#cua-time .label { display: flex; align-items: baseline; justify-content: space-between; gap: 0.75rem; }
#cua-time strong { font-size: 1.125rem; white-space: nowrap; }
#cua-time .track { display: grid; margin-block: 0.375rem 0.5rem; font-size: 0.875rem; line-height: 2.25rem; text-align: center; white-space: nowrap; }
#cua-time .track > * { min-width: 0; box-shadow: inset -2px 0 var(--bg-secondary); }
#cua-time .track > :first-child { border-radius: 5px 0 0 5px; }
#cua-time .track span { background: var(--text-muted); }
#cua-time .track span:first-child { background: var(--text-primary); }
#cua-time .track b { background: var(--accent); color: var(--bg-primary); font-weight: 600; }
#cua-time .track em { border-radius: 0 5px 5px 0; background: var(--accent-soft); color: var(--text-primary); font-style: normal; }
#cua-time .phases { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.875rem; color: var(--text-secondary); }
#cua-time .phases b { font-weight: 600; color: var(--text-primary); }
#cua-time .phases span::before { content: ""; display: inline-block; width: 0.625rem; height: 0.625rem; margin-right: 0.375rem; border-radius: 2px; background: var(--accent); }
#cua-time .phases span:first-child::before { background: var(--text-primary); }
#cua-time .phases span:last-child::before { background: var(--text-muted); }
@container (max-width: 26rem) {
  #cua-time .phases b { display: block; padding-left: 1rem; }
}
@container (max-width: 17rem) {
  #cua-time .phases { display: grid; gap: 0; }
  #cua-time .phases b { display: inline; padding-left: 0; }
}
@container (max-width: 11rem) {
  #cua-time .label { display: block; }
  #cua-time strong { display: block; }
  #cua-time .track { grid-template-rows: 2.25rem; }
  #cua-time .track b { font-size: 0; }
  #cua-time .track em { grid-area: 2 / 1 / 3 / -1; margin-top: 0.25rem; border-radius: 5px; }
}
#cua-time, .click-note { scroll-margin-top: 6rem; }
.click-note { max-width: var(--text); margin-top: 0.75rem; color: var(--text-secondary); font-size: 0.9375rem; line-height: 1.6; }
#click-timing { margin-top: 3rem; padding-top: 1.25rem; border-top: 1px solid var(--border); }
</style>

## Previous reports

While looking into the change, the agent found [an earlier issue by @zjclyz](https://github.com/trycua/cua/issues/9784). They had timed a click all the way to the application receiving it and proposed computing the window size from macOS instead of taking a screenshot.

At the time of that issue, Cua was taking a screenshot just to get the window size **twice** for a single click.

By the time I wrapped up [my PR](https://github.com/trycua/cua/pull/10289), [another change](https://github.com/trycua/cua/pull/10302) had already landed. It got rid of the second screenshot and removed PNG encoding from that path. In the default background mode, though, there was still one screenshot left.

## Why measuring a window isn’t simple

Asking macOS for a window’s size sounds trivial until you look at the edge cases.

First, macOS reports window dimensions in points, not pixels. Say macOS tells you a window is 1,000 points wide. On one of my displays that is 1,000 pixels. On the other it is 2,000. Cua needs pixels because the agent is clicking on a pixel in an image. Now drag that window halfway onto the other display, and suddenly taking a screenshot starts looking a little more reasonable.

Second, macOS windows don’t always behave the way you expect. Someone once asked Cua for a screenshot of [the Open dialog in Chrome](https://github.com/trycua/cua/issues/2237) and got the whole Chrome window back instead. Pick a spot on that screenshot, and Cua would try to click relative to the corner of the dialog instead of the full window. The [original fix](https://github.com/trycua/cua/pull/2645) used the size of the screenshot to check that the two actually lined up.

## What we changed

Rather than trying to handle every edge case with math, we went with a fast path and a safe fallback.

We implemented the part of @zjclyz’s proposal that uses the window bounds and display scale. When an ordinary window sits completely on one display at 1x or 2x, Cua does the math directly. It rounds the result the same way it does when taking a screenshot.

For the tricky cases, it still falls back to taking a screenshot. That covers windows across displays, attached sheets, Open and Save dialogs, and a few other cases. Either way, it requires the same permissions.

The chart above times a button click. We also timed just the part where Cua measures the window. We tested [seven windows](https://github.com/trycua/cua/pull/10289) on my MacBook, alternating between the two methods for nine rounds. Depending on the window, the median was 37 to 41 ms for the screenshot and 12 to 13 ms for the math. Both returned the exact same size and scale every time.

We also ran a separate test comparing the calculation against real screenshots of eight windows across both displays.

## Merging it

[Cua merged the change](https://github.com/trycua/cua/pull/10390) in their own PR. They caught a couple of places where our code was asking macOS for information we already had. They removed those extra lookups and added more tests.

On December 27, my change shipped in [Cua Driver 0.87.0](https://github.com/trycua/cua/releases/tag/cua-driver-rs-v0.87.0).

When I saw the original screenshot code, my first thought was that an agent probably wrote it. I have no idea if one did. The click landed in the right place, even in the weird edge cases, and it was fast enough.

I think a lot of our work as software engineers is going to be asking more of the things we build and the tools we use. That means noticing stuff like this and caring enough to iron it out.

If code is cheap, why settle for just writing it faster? We should be building software that’s beautiful, fast, and secure.

<aside class="click-note" id="click-timing" role="doc-footnote">
<sup>1</sup> <b>How I timed it.</b> I had an agent build a tiny macOS app and click the same pixel in its 960 × 664 window. We timed each background click from the MCP request until the button fired. Each row shows the median click from 21 pairs on my M2 Pro. We warmed up both instrumented debug builds once and alternated which went first. Times are rounded independently. <a href="#cua-time" role="doc-backlink" aria-label="Back to the button timing chart">↩</a>
</aside>
<aside class="click-note" id="click-screenshot" role="doc-footnote">
<sup>2</sup> <b>Why another screenshot?</b> Cua already had a screenshot of the button. The first version took another one to measure the window. The second calculated the size from the window bounds and display scale. <a href="#cua-time" role="doc-backlink" aria-label="Back to the button timing chart">↩</a>
</aside>
