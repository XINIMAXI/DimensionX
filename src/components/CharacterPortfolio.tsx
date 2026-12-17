import { ArrowLeft, Shield, Sparkles, Swords, Zap } from 'lucide-react';
import { useState } from 'react';
import { audioSynth } from '../game/audioSynth';
import { CHARACTERS, ELEMENT_META } from '../game/characters';
import type { ExtractedCharacterAssets } from '../game/spriteExtractor';
import type { SkillDefinition } from '../game/types';

interface CharacterPortfolioProps {
  assets: Map<string, ExtractedCharacterAssets> | null;
  initialCharacterId?: string;
  onBackToBattle: () => void;
  onTestCharacterInBattle: (characterId: string) => void;
}

export function CharacterPortfolio({
  assets,
  initialCharacterId,
  onBackToBattle,
  onTestCharacterInBattle,
}: CharacterPortfolioProps) {
  const [selectedId, setSelectedId] = useState<string>(initialCharacterId ?? CHARACTERS[0].id);
  const [previewSkillId, setPreviewSkillId] = useState<string>(CHARACTERS[0].skills[3].id);
  const [vfxPulseKey, setVfxPulseKey] = useState<number>(0);

  const character = CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];
  const charAsset = assets?.get(character.id);
  const elem = ELEMENT_META[character.element];

  const activeSkill: SkillDefinition =
    character.skills.find((s) => s.id === previewSkillId) ?? character.skills[0];

  const handleSelectChar = (id: string) => {
    audioSynth.playUiSelect(1.05);
    setSelectedId(id);
    const nextChar = CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
    setPreviewSkillId(nextChar.skills[3]?.id ?? nextChar.skills[0].id);
  };

  const handlePreviewSkill = (skill: SkillDefinition) => {
    audioSynth.playSkillCast(skill.element, Boolean(skill.isUltimate));
    setPreviewSkillId(skill.id);
    setVfxPulseKey((k) => k + 1);
  };

  return (
    <div
      data-view="portfolio"
      className="fixed inset-0 z-30 flex flex-col overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 26% 38%, rgba(28, 34, 58, 0.98) 0%, rgba(10, 12, 20, 0.99) 70%)',
      }}
    >
      {/* Top Bar: Roster Tabs + Return Action */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 md:px-10 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              audioSynth.playUiSelect(0.95);
              onBackToBattle();
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-amber-100 border border-white/15 hover:border-amber-300/60 hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ย้อนกลับ · Back</span>
          </button>
          <h2 className="font-display text-lg md:text-xl font-bold tracking-wider text-amber-50 whitespace-nowrap">
            CHARACTER PORTFOLIO
          </h2>
        </div>

        {/* 5-Character Selector Strip */}
        <nav aria-label="Character roster" className="flex items-center gap-2 overflow-x-auto py-1">
          {CHARACTERS.map((c) => {
            const isSelected = c.id === character.id;
            const thumb = assets?.get(c.id)?.spriteDataUrl;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectChar(c.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                  isSelected
                    ? 'text-slate-950 font-semibold border-transparent shadow-md'
                    : 'text-slate-200 border-white/10 hover:border-white/30 bg-white/[0.03]'
                }`}
                style={isSelected ? { backgroundColor: c.accentHex } : undefined}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 object-contain pixelated"
                  />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.accentHex }}
                  />
                )}
                <span>{c.name}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Split Portfolio Showcase */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 px-5 md:px-10 py-6 overflow-y-auto thin-scroll">
        {/* Left Visual Stage: Full Portrait + Pixel Sprite */}
        <section className="lg:col-span-5 relative flex flex-col justify-between rounded-xl border border-white/10 overflow-hidden min-h-[420px] lg:min-h-0 p-6"
          style={{
            background: `radial-gradient(circle at 52% 45%, ${character.accentHex}26 0%, rgba(13, 16, 28, 0.92) 72%)`,
          }}
        >
          {/* Animated Skill Aura Burst when user previews a skill */}
          <div
            key={vfxPulseKey}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-40 transition-opacity duration-500"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${activeSkill.primaryColor}45 0%, ${activeSkill.secondaryColor}18 40%, transparent 72%)`,
            }}
          />

          <div className="relative z-10 flex items-center justify-between text-xs text-slate-300/85">
            <span>{character.faction}</span>
            <span style={{ color: elem.color }} className="font-semibold">
              {elem.label} · {elem.labelTh}
            </span>
          </div>

          {/* Portrait + Pixel Sprite Side-by-Side */}
          <div className="relative z-10 flex-1 flex items-center justify-center my-2 min-h-[280px]">
            {charAsset?.portraitDataUrl ? (
              <img
                src={charAsset.portraitDataUrl}
                alt={`${character.name} full illustration`}
                referrerPolicy="no-referrer"
                className="max-h-[380px] lg:max-h-[460px] w-auto object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.75)]"
              />
            ) : (
              <div className="w-48 h-64 rounded-lg border border-white/10 flex items-center justify-center text-sm text-slate-400">
                {character.name}
              </div>
            )}

            {/* Floating Pixel Sprite Pedestal */}
            <div
              className="absolute bottom-2 left-2 md:left-4 flex flex-col items-center p-3 rounded-xl border border-white/15"
              style={{ backgroundColor: 'rgba(10, 12, 22, 0.85)' }}
            >
              {charAsset?.spriteDataUrl ? (
                <img
                  src={charAsset.spriteDataUrl}
                  alt={`${character.name} 2D pixel sprite`}
                  referrerPolicy="no-referrer"
                  className="h-24 md:h-28 w-auto object-contain pixelated animate-sprite-float"
                />
              ) : (
                <div className="w-16 h-20 bg-white/5 rounded" />
              )}
              <span className="mt-1.5 text-[11px] text-slate-300">2D Pixel Sprite</span>
            </div>
          </div>

          <blockquote className="relative z-10 pt-3 border-t border-white/10 text-sm italic text-amber-100/85">
            “{character.quoteTh}”
          </blockquote>
        </section>

        {/* Right Details Column: Identity, Base Stats, Lore & 4 Skills */}
        <section className="lg:col-span-7 flex flex-col gap-5">
          {/* Identity & Test-in-Arena CTA */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{character.defaultSide === 'hero' ? 'Vanguard Hero' : 'Elite Adversary'}</span>
                <span aria-hidden="true">·</span>
                <span>{character.weaponName}</span>
                <span aria-hidden="true">·</span>
                <span>{character.roleTh}</span>
              </div>
              <h1 className="mt-1 font-display text-3xl md:text-4xl font-bold text-amber-50">
                {character.name}{' '}
                <span className="text-xl md:text-2xl font-normal text-slate-300">
                  — {character.title}
                </span>
              </h1>
              <p className="mt-0.5 text-sm font-medium" style={{ color: character.accentHex }}>
                {character.titleTh}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                audioSynth.playUiSelect(1.1);
                onTestCharacterInBattle(character.id);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-slate-950 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: character.accentHex }}
            >
              <Swords className="w-4 h-4" />
              <span>ทดสอบตัวละครนี้ในสนามรบ</span>
            </button>
          </div>

          {/* Lore Paragraph */}
          <p className="text-sm text-slate-200/90 leading-relaxed max-w-3xl">
            {character.loreTh}
          </p>

          {/* Tabular Base Attributes + Weaknesses (No upgrade system as requested) */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 p-4 rounded-xl border border-white/10 bg-white/[0.025]">
            {[
              { label: 'HP', value: character.maxHp },
              { label: 'SP', value: character.maxSp },
              { label: 'ATK', value: character.atk },
              { label: 'DEF', value: character.def },
              { label: 'SPD', value: character.spd },
              { label: 'SHIELD', value: character.maxShield },
            ].map((stat) => (
              <div key={stat.label} className="flex flex-col">
                <span className="text-[11px] uppercase tracking-wider text-slate-400">
                  {stat.label}
                </span>
                <span className="font-mono-num text-lg font-bold text-slate-50">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>

          {/* Weaknesses Row */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="text-slate-400">จุดอ่อนธาตุ (Weaknesses):</span>
            {character.weaknesses.map((w, idx) => (
              <span key={w} className="inline-flex items-center gap-1.5 font-medium" style={{ color: ELEMENT_META[w].color }}>
                {idx > 0 && <span className="text-slate-500 mr-1">/</span>}
                <span>{ELEMENT_META[w].labelTh} ({ELEMENT_META[w].label})</span>
              </span>
            ))}
          </div>

          {/* 4 Signature Skills Showcase */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-100">
                คลังสกิลประจำตัว · Signature Arts (คลิกเพื่อดูเอฟเฟกต์)
              </h3>
              <span className="text-xs text-slate-400">4 Fixed Combat Skills</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {character.skills.map((skill) => {
                const sElem = ELEMENT_META[skill.element];
                const isActive = skill.id === activeSkill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => handlePreviewSkill(skill)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.07] border-amber-300/60 shadow-lg'
                        : 'bg-white/[0.025] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: skill.primaryColor }}
                          />
                          <span className="font-semibold text-sm text-slate-50">
                            {skill.nameTh}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {skill.name} · {sElem.labelTh}
                        </div>
                      </div>

                      <div className="font-mono-num text-xs font-semibold text-sky-300 shrink-0">
                        {skill.spCost === 0 ? '0 SP (+15)' : `${skill.spCost} SP`}
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs text-slate-200/85 leading-relaxed">
                      {skill.descriptionTh}
                    </p>

                    <div className="mt-3 flex items-center gap-3 text-[11px] font-mono-num text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-300" />
                        {skill.powerMultiplier > 0 ? `x${skill.powerMultiplier.toFixed(2)} DMG` : 'Support'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Shield className="w-3 h-3 text-sky-300" />
                        {skill.shieldBreak > 0 ? `${skill.shieldBreak * skill.hits} Break` : 'No Break'}
                      </span>
                      {skill.isUltimate && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                          <Sparkles className="w-3 h-3" />
                          Ultimate
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
