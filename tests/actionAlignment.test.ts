import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ActionId } from '../shared/types';
import { isTimedClip, timedClips, pickCompanionClip, ANIMATION_SEQUENCES, type AnimationClipId } from '../src/data/animationManifest';
import { INTERACTION_SPRITES, OUTFIT_SCENE_SPRITES } from '../src/data/spriteManifest';
import { SCENE_LIST } from '../src/data/scenes';

// Public actions may use another clip name, a timed interaction, or a static sprite.
const routes = {
  wave: 'idle', decode: 'decode_scan', headphones: null, corner_hide: null,
  cheer_coins: 'cheer_coins', takeoff: 'feed_red', hold_head: 'hold_head',
  pass_water: 'pass_water', empty_pockets: 'empty_pockets', stretch: null,
  yawn: null, spin_dagger_sleep: 'sleepy_doze', dodge: null, unbox: 'unbox',
  harmonica: 'harmonica', heal_medkit: 'heal_medkit', gun_shake: 'gun_shake',
  hug_red_loot: 'hug_red_loot', rat_crouch: 'rat_crouch', swipe_card: 'swipe_card',
  overweight_waddle: 'overweight_waddle', drop_bag_sprint: 'drop_bag_sprint',
} satisfies Record<ActionId, AnimationClipId | null>;
const ids = [...Object.keys(routes), 'jiahao_shake'].sort();
const source = (path: string) => readFileSync(resolve(path), 'utf8');
const literals = (text: string) => Array.from(text.matchAll(/['"]([a-z_]+)['"]/g), m => m[1]).sort();

describe('Public avatar action contract', () => {
  it('matches the type, both model schemas, parser and sprite table', () => {
    expect(literals(source('shared/types.ts').match(/type\s+ActionId\s*=([^;]+)/)?.[1] ?? '')).toEqual(ids.filter((id) => id !== 'jiahao_shake'));
    const schemas = [...source('src/data/persona.ts').matchAll(/"action_id"\s*:\s*"([a-z_]+(?:\|[a-z_]+)+)"/g)];
    expect(schemas.length).toBeGreaterThanOrEqual(2);
    for (const [, schema] of schemas) expect(schema.split('|').sort()).toEqual(ids.filter((id) => id !== 'jiahao_shake'));
    expect(literals(source('src/services/orchestrator.ts').match(/const VALID_ACTIONS[^[]*\[([^\]]*)\]/)?.[1] ?? '')).toEqual(ids.filter((id) => id !== 'jiahao_shake'));
    expect(Object.keys(OUTFIT_SCENE_SPRITES.ai_unified).sort()).toEqual(ids.filter((id) => id !== 'jiahao_shake'));
    expect(ANIMATION_SEQUENCES.jiahao_shake).toBeDefined();
    for (const scene of SCENE_LIST) expect(ids).toContain(scene.actionId);
  });

  it('rejects unknown references in examples and meme triggers, including embedded JSON', () => {
    function walk(value: unknown): void {
      if (typeof value === 'string' && value.startsWith('action:')) {
        expect(ids).toContain(value.slice('action:'.length));
      } else if (typeof value === 'string' && /^[\[{]/.test(value.trim())) {
        let parsed: unknown;
        try { parsed = JSON.parse(value); } catch { return; }
        walk(parsed);
      } else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
          if (key === 'action_id' || key === 'actionId') expect(ids).toContain(item);
          if (key === 'animationTriggers') for (const id of Object.keys(item)) expect(ids).toContain(id);
          walk(item);
        }
      }
    }
    for (const file of ['dynamicExamples', 'memeBank']) walk(JSON.parse(source(`src/data/${file}.json`)));
  });

  it('accounts for all public routes and internal clips, including four distinct timed frames', () => {
    const internal = ['headpat', 'cheek_pinch', 'croc_ride', 'poke_bounce', 'tea_heal', 'wooden_fish', 'dagger_trick', 'jiahao_shake', 'bush_peek', 'safebox_stuff', 'show_chess', 'show_ventilator', 'talk'];
    const mapped = Object.values(routes).filter(id => id !== null);
    expect(Object.keys(ANIMATION_SEQUENCES).sort()).toEqual([...mapped, ...internal].sort());
    for (const [id, durations] of [['gun_shake', [115, 95, 105, 145]], ['harmonica', [220, 220, 220, 220]], ['heal_medkit', [200, 200, 200, 200]]] as const) {
      const clip = ANIMATION_SEQUENCES[id];
      expect(clip.loop).toBe(true);
      expect(clip.steps.map(s => s.durationMs)).toEqual(durations);
      expect(clip.steps.map(s => s.src)).toEqual(Array.from({ length: 4 }, (_, n) => `./sprites/anim/${id}_${n + (id === 'gun_shake' ? 0 : 1)}.webp`));
      expect(OUTFIT_SCENE_SPRITES.ai_unified[id].src).toBe(clip.steps[0].src);
    }
  });

  it('routes timed IDs to complete cycles and rejects unsafe model healing', () => {
    for (const id of ['harmonica', 'heal_medkit', 'gun_shake'] as const) {
      expect(isTimedClip(id)).toBe(true);
      const cycle = ANIMATION_SEQUENCES[id].steps.reduce((sum, frame) => sum + frame.durationMs, 0);
      expect(timedClips[id] % cycle).toBe(0);
    }
    expect(pickCompanionClip('来一段', '好呀', 'harmonica')).toBe('harmonica');
    expect(pickCompanionClip('倒地等拉', '', 'heal_medkit')).toBeNull();
  });

  it('checks every sprite, interaction and clip step is a nonempty image on disk', () => {
    const paths = new Set<string>(Object.values(INTERACTION_SPRITES));
    for (const sprite of Object.values(OUTFIT_SCENE_SPRITES.ai_unified)) {
      expect(sprite.src).toBe(`./sprites/${sprite.fileName}`);
      paths.add(sprite.src);
    }
    for (const [id, clip] of Object.entries(ANIMATION_SEQUENCES)) {
      expect(clip.id).toBe(id);
      expect(clip.steps.length).toBeGreaterThan(0);
      for (const step of clip.steps) {
        expect(step.durationMs).toBeGreaterThan(0);
        paths.add(step.src);
      }
    }
    for (const path of paths) {
      expect(path).toMatch(/^\.\/sprites\/(?:[\w-]+\/)*[\w-]+\.(?:png|webp)$/);
      const stat = statSync(resolve('public', path));
      expect(stat.isFile() && stat.size > 0, path).toBe(true);
    }
  });
});
