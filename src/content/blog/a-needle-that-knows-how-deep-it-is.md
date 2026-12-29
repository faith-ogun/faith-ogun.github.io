---
title: "A needle that knows how deep it is"
description: "My QNX Global Hackathon entry, built on my desk in a week with a starter kit and a hobby servo. QNX 8.0 finds silicone skin by touch and stops a syringe needle 5.00 mm past it, whatever its AI does. Fifteen of fifteen runs on the real rig landed on that depth at three skin heights, after the plan I started with failed on its first real push."
date: 2026-12-13
category: workbench
heroKicker: "Workbench · Real-time systems"
readingTime: "7 min read"
tags: ["QNX", "Real-time systems", "Resource managers", "Safety", "Embedded", "Robotics", "Hackathon"]
hero: "/assets/video/puncture-stop.mp4"
heroPoster: "/assets/blog/puncture/puncture-stop-poster.jpg"
---

<figure>
  <video src="/assets/video/puncture-stop.mp4" poster="/assets/blog/puncture/puncture-stop-poster.jpg" autoplay loop muted playsinline></video>
  <figcaption>The real rig on 12 December: the needle touches the skin, the live screen counts the depth from that touch, and QNX stops it at 5.00 mm.</figcaption>
</figure>

The QNX Global Hackathon, run by BlackBerry QNX on Devpost, has a Robotics & Medical category, and I entered it with Puncture: a servo pushes a 23G syringe needle into 3 mm silicone practice skin, and QNX 8.0 decides when it stops. Real-time systems, embedded C and QNX were all new to me on 7 December. The rig is a lab stand, a metal-gear servo cable-tied to its foot, a spare syringe barrel as the arm, an embroidery hoop holding the skin, and a force sensor under one of the hoop's three feet, all driven from the controller board in my starter kit.

## Why depth, and why from the touch

When you give an injection, the layer you are aiming for sits at a depth you cannot see, and it moves between people and between sites. On CT, only 32% of "intramuscular" buttock injections reached muscle, and 8% in women ([Chan 2006](https://pubmed.ncbi.nlm.nih.gov/16495027/)). A fixed travel cannot fit every body: the same adrenaline autoinjectors risk reaching bone in 32% of children under 15 kg and landing in fat in 33% of adults ([Dreborg 2018](https://pubmed.ncbi.nlm.nih.gov/29499370/)). And needles are starting to go in without a hand on them: the FDA authorised the first standalone robotic blood-draw device on 19 August 2026 ([FDA](https://www.fda.gov/news-events/press-announcements/fda-authorizes-first-its-kind-robotic-blood-draw-device)).

So the question I gave the rig was simple. Can a machine find the surface by feel, count the depth from there, and stop at the same depth however the skin sits, even when the software that sets its speed crashes?

## The plan that failed on the first push

Puncture began as a needle that stops the moment the skin gives: the force rises, peaks and drops as the tip breaks through. By 9 December the whole QNX side was built for that against a simulated rig, and it passed: 30 of 30 runs stopped on the give.

On 11 December the real silicone answered. In nine recorded pushes, contact was sharp every time, from zero to a clear load within about half a millimetre, and the force never dropped, at any speed and with lubricant. The skin grips the needle and is dragged down with it. The same pushes showed the contact point moving more than 4 mm whenever the hoop shifted.

That killed the give and handed me a better signal. The touch was the cleanest event the sensor saw, so the design turned around it: the guard finds the skin by touch and measures depth from there, and the AI was retrained to predict the force at the target depth instead of the moment of breakthrough. The story became the tagline: a needle that knows how deep it is.

## How it is built

<figure>
  <img src="/assets/blog/puncture/architecture.webp" alt="Puncture's architecture in three layers: QNX 8.0 makes every stop decision, an AI that can only propose a speed, and a bridge and controller board that each keep their own cut-out." width="1800" height="1080" loading="lazy" />
  <figcaption>Three layers, one rule: QNX makes every decision, and each layer below can still stop the needle on its own.</figcaption>
</figure>

- **QNX 8.0, in QEMU on my laptop, decides every stop.** Two resource managers turn the hardware into files: `/dev/force` serves the force sensor and `/dev/needle` drives the needle. A guard wakes on a timer pulse every millisecond at high real-time priority, runs the stop rules on every force sample, and is the only program allowed to write to `/dev/needle`. If the guard dies, `rm_needle` sees its writer close and stops and latches the needle.
- **A small AI sets the speed and can only ask.** It is a network of 193 numbers running inside QNX at low priority. It reads the force curve and proposes a speed: fast through air, slower once touching, slower still near the target. A QNX security policy gives it its own type, and the kernel refuses that type the needle outright.
- **SLM starts all four programs and restarts any that die**, and tracelogger records the kernel's view of it all.
- **A bridge on the laptop carries messages and decides nothing.** The controller board drives the servo and has its own cut-out: if no word arrives from QNX for 150 ms, it stops the servo itself.

One constraint shaped the evidence. QNX would not start under Apple's hardware virtualisation on my M4, so QEMU runs it in software emulation, and timing measured there describes the Mac. Every result below is a count or a depth, never a microsecond.

## What the rig counted

I fixed the run counts before the counted runs started, on Saturday 12 December, with every run on the same guard build.

<figure>
  <img src="/assets/blog/puncture/depth-chart.webp" alt="Chart of fifteen runs at three skin heights: each bar marks where the needle met the skin and each dot the stop 5.00 mm past it, beside a dashed line for a fixed travel to 52 mm." width="1650" height="830" loading="lazy" />
  <figcaption>Each run: the skin's surface at contact (bar) and the stop 5.00 mm past it (dot), at three skin heights. The dashed line is a fixed travel to 52 mm, for comparison.</figcaption>
</figure>

**Fifteen of fifteen depth runs stopped 5.00 mm past contact.** I raised the skin on card between sets, so the contact point sat at three heights about 7 mm apart, from 39.8 to 47.6 mm below the needle's start. The guard was never told where the skin was. A needle that stopped at a fixed 52 mm of travel would have ended 5, 7 and 12 mm into the skin across those same runs.

<figure>
  <img src="/assets/blog/puncture/ai-speed.webp" alt="Chart comparing seconds from arming to the stop for five runs with the AI setting the speed and five at a fixed slow speed." width="1600" height="686" loading="lazy" />
  <figcaption>Seconds from arming to the stop, five runs each. Every run stopped at 5.00 mm past contact.</figcaption>
</figure>

**The AI reached the same depth about a quarter sooner**, in 5 of 5 runs: 15.8 to 17.6 seconds from arming to the stop, against 21.7 to 21.8 seconds at a fixed slow speed. The speed changed; the stop did not.

<figure>
  <img src="/assets/blog/puncture/kernel-trace.webp" alt="A kernel trace, in order, of the guard being killed on the rig and the needle being stopped." width="1500" height="1035" loading="lazy" />
  <figcaption>A kernel trace of the guard being killed on the rig, in order.</figcaption>
</figure>

**Thirteen of thirteen fault tests passed**: twelve fault runs and the kernel's refusal. I killed the AI mid-approach three times, and the guard held until SLM brought it back; all three ended at 5.00 mm. I killed the guard itself three times after contact, and `rm_needle` stopped the needle as its writer died. Freezing or killing the bridge cut the rig off from QNX, and the controller board's cut-out halted the needle in the air. Unplugging the force sensor stopped the run as "signal lost after contact", or as "no skin within reach" at 56.9 mm if it happened before the touch. And a program running as the AI's type was refused `/dev/needle` by the kernel with "Operation not permitted".

## What didn't work

- **The give.** It never came, on any push, and the depth story replaced it.
- **The hard-object stop on the real rig.** I pinned a badge under the skin to stand in for bone, and it rode down with the skin instead of resisting. The obstruction rule works on the simulated rig through QNX, 5 of 5, and an anchored "bone" is the next build.
- **Stopping too early.** The skin settles just after contact, which tripped the "signal lost" rule in the first runs. The rule now waits until 2 mm past contact before it judges the signal.
- **The USB link.** On 10 December the controller board's USB chip garbled about one command line in eight whenever both directions were busy. Every line now carries a checksum, `rm_needle` restates its command every 20 ms, and the guard resends until the rig's state shows the command arrived.

## Limits

This is a demonstration model, not for clinical use: a tabletop rig, a hobby servo and silicone practice skin. It does not show that force identifies tissue layers in living people. The timing describes an emulated system on a laptop, so the evidence is counts and depths. It is one rig and one skin, measured over one afternoon.

## The part that transfers

Measure from the event your sensor actually sees. I designed for a breakthrough that silicone never produced, and the fix was to stop guessing at the hard signal and count from the clean one.

The other lesson is about who is allowed to stop the machine. One process owns every stop. The clever part, the AI, can only ask, and the kernel enforces that. When anything above the floor fails, the layer below it stops the needle on its own.

You can try the rig in your browser on the [simulator](https://puncture-qnx.web.app/simulator/), read the code on [GitHub](https://github.com/faith-ogun/Puncture), and [watch the film](https://youtu.be/M592nwESWxA). The driver behind the fail-safe stop also became a codelab, *[A Fail-Safe Stop in a QNX Resource Manager](https://github.com/qnx/codelabs/pull/142)*.

For the engineering behind it, with the requirements, the options I weighed and what each choice cost, read the [case study](/projects/puncture/).
