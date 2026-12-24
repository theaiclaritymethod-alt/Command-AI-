import type { TradingBotPlatform, TradingBotStatus } from '../shared/types.ts';

export interface TradingBotPreset {
  name: string;
  fileName: string;
  version: string;
  platform: TradingBotPlatform;
  magicNumber: string;
  strategySummary: string;
  timeframes: string;
  riskSummary: string;
  auditFindings: string;
  sourceCode: string;
  status: TradingBotStatus;
}

export const TRADING_PROJECT_PRESET = {
  title: 'Trading',
  description:
    'MetaTrader 5 Expert Advisors under Mel de Bruyn Inc. (Emmy EMA Crossover, Emmy Richie EA, Emmy Scalper, Emmy NASDAQ EA) — strategy specs, risk rules, code audits, and .mq5 source archive.',
  status: 'In Progress' as const,
  progress: 65,
  ownerName: 'Mel Koen',
};

export const TRADING_KNOWLEDGE_PRESET = {
  title: 'Trading — MetaTrader 5 Expert Advisors & Audit',
  category: 'Architecture & Ops' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Trading Project — MetaTrader 5 Expert Advisors (4 Bots)

## Bot Roster & Magic Number Map (No Collisions)
1. Emmy_EMA_Crossover.mq5 (v2.12 · Magic 987654) — 20/50 EMA crossover on closed bars + H1 HTF filter + ADX >= 20 + ATR SL/TP/BE/Trailing + per-tick spread retry + min-lot overrun guard.
2. Emmy_Richie_EA.mq5 (v1.02 · Magic 1004) — Liquidity Sweep & J-Hook Reversal aligned with 200 EMA, 1:2.5 RR, $20 daily loss circuit breaker.
3. Emmy Scalper.mq5 (v1.02 · Magic 777101) — 9/21 EMA cross aligned with 200 EMA, ATR 1.5x SL / 2.0x RR, session 08:00–17:00, $100 profit / $50 loss daily circuit breaker.
4. Emmy_NASDAQ_EA.mq5 (v3.06 · Magic 1002050) — M15 20/50 EMA + H1 200 EMA + ADX >= 25 + built-in MQL5 Economic Calendar news filter (±15 min) + 3% daily drawdown breaker + 20:00 daily summary.

## Security & Secret Handling
- Never save or share .set files or screenshots containing Telegram Bot Tokens or Chat IDs.
- Keep Telegram alerts disabled in Strategy Tester and whitelist https://api.telegram.org in MT5 Tools > Options > Expert Advisors.

## Top Code Fixes Needed Across Bots
1. Emmy_NASDAQ_EA.mq5: Fix daily equity reset (startingEquity never resets on a new day) and move lastBarTime = currentBarTime above the entry condition so every tick does not hammer CalendarValueHistory.
2. Emmy Scalper.mq5: Add HasOpenPosition() duplicate-trade protection, implement SendTelegramAlert() (currently missing despite input parameters), and enforce SYMBOL_TRADE_STOPS_LEVEL minimum stop distance.
3. Emmy_Richie_EA.mq5: Check J-Hook break on closed bar/intra-bar consistently, skip Telegram WebRequests inside MQL_TESTER, and add spread + min-lot overrun guards.`,
};

const EMMY_EMA_CROSSOVER_CODE = `//+------------------------------------------------------------------+
//|                                           Emmy_EMA_Crossover.mq5 |
//|                                  20/50 EMA Crossover EA (v2.12)  |
//+------------------------------------------------------------------+
#property copyright "Mel de Bruyn Inc."
#property version   "2.12"
#property strict

#include <Trade\\Trade.mqh>

//--- INPUT PARAMETERS
input group "--- Core Strategy Settings ---"
input int                  InpFastEMA          = 20;          // Fast EMA Period
input int                  InpSlowEMA          = 50;          // Slow EMA Period
input int                  InpATRPeriod        = 14;          // ATR Period
input double               InpATRSLMultiplier  = 2.0;         // ATR Stop Loss Multiplier
input int                  InpMaxSLPoints      = 200;         // Hard Max SL Points (0 = no cap)
input int                  InpTPPoints         = 0;           // Fixed TP in Points (0 = use ATR TP)
input double               InpATRTPMultiplier  = 3.0;         // ATR Take Profit Multiplier

input group "--- Direction & Spread Filters ---"
input bool                 InpAllowBuy         = true;        // Allow BUY Trades
input bool                 InpAllowSell        = true;        // Allow SELL Trades
input int                  InpMaxSpread        = 30;          // Max Spread (Points, 0 = Off)

input group "--- Trend Filters ---"
input bool                 InpUseHTFFilter     = true;        // Use HTF EMA Trend Filter
input ENUM_TIMEFRAMES      InpHTFTimeframe     = PERIOD_H1;   // HTF Timeframe
input bool                 InpUseADXFilter     = true;        // Use ADX Trend-Strength Filter
input int                  InpADXPeriod        = 14;          // ADX Period
input double               InpMinADX           = 20.0;        // Minimum ADX to Trade

input group "--- Session Filter (Broker Server Time) ---"
input bool                 InpUseSession       = false;       // Restrict Trading Hours
input int                  InpSessionStartHour = 7;           // Start Hour (inclusive)
input int                  InpSessionEndHour   = 20;          // End Hour (exclusive)

input group "--- Risk & Capital Protection ---"
input double               InpRiskPercent      = 1.0;         // Risk Per Trade (% of Equity)
input double               InpMaxRiskOverrun   = 1.5;         // Skip trade if min lot risks > this x target risk

input group "--- Breakeven (ATR-based; 0 ATR mult = use points) ---"
input bool                 InpUseBreakeven     = true;        // Enable Auto Breakeven
input double               InpBEATRMult        = 1.0;         // Trigger at X * ATR profit
input int                  InpBreakevenPts     = 60;          // Fallback Trigger (Points)
input int                  InpBEBufferPts      = 5;           // Extra buffer over spread (Points)

input group "--- Trailing Stop (ATR-based; 0 ATR mult = use points) ---"
input bool                 InpUseTrailingStop  = true;        // Enable Trailing Stop
input double               InpTrailATRMult     = 1.5;         // Trail distance = X * ATR
input int                  InpTrailingStopPts  = 90;          // Fallback Trail Distance (Points)
input int                  InpTrailingStepPts  = 20;          // Trailing Step (Points)

input group "--- Expert Identity & Telegram ---"
input ulong                InpMagicNumber      = 987654;      // Magic Number (Emmy)
input string               InpTradeComment     = "Emmy EMA M15"; // Order Comment
input bool                 InpSendTelegram     = false;       // Telegram Alerts (needs WebRequest whitelist)
input string               InpTelegramToken    = "";          // Telegram Bot Token (do not share .set files)
input string               InpTelegramChatID   = "";          // Telegram Chat ID

//--- GLOBALS
CTrade   trade;
int      handleFastEMA, handleSlowEMA, handleATR, handleADX;
int      handleHTFFastEMA, handleHTFSlowEMA;
datetime lastBarTime;
int      pendingSignal = 0;   // +1 buy, -1 sell, 0 none (retried each tick within the bar)
double   pendingATR    = 0.0;

//+------------------------------------------------------------------+
int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);

   handleFastEMA = iMA(_Symbol, _Period, InpFastEMA, 0, MODE_EMA, PRICE_CLOSE);
   handleSlowEMA = iMA(_Symbol, _Period, InpSlowEMA, 0, MODE_EMA, PRICE_CLOSE);
   handleATR     = iATR(_Symbol, _Period, InpATRPeriod);
   handleADX     = INVALID_HANDLE;
   handleHTFFastEMA = INVALID_HANDLE;
   handleHTFSlowEMA = INVALID_HANDLE;

   if(InpUseADXFilter)
      handleADX = iADX(_Symbol, _Period, InpADXPeriod);

   if(InpUseHTFFilter)
   {
      handleHTFFastEMA = iMA(_Symbol, InpHTFTimeframe, InpFastEMA, 0, MODE_EMA, PRICE_CLOSE);
      handleHTFSlowEMA = iMA(_Symbol, InpHTFTimeframe, InpSlowEMA, 0, MODE_EMA, PRICE_CLOSE);
      if(handleHTFFastEMA == INVALID_HANDLE || handleHTFSlowEMA == INVALID_HANDLE)
      {
         Print("[Emmy Error] Failed to create HTF handles.");
         return(INIT_FAILED);
      }
   }

   if(handleFastEMA == INVALID_HANDLE || handleSlowEMA == INVALID_HANDLE || handleATR == INVALID_HANDLE ||
      (InpUseADXFilter && handleADX == INVALID_HANDLE))
   {
      Print("[Emmy Error] Failed to create indicator handles.");
      return(INIT_FAILED);
   }

   lastBarTime = 0;
   Print("[Emmy Initialized] v2.12 on ", _Symbol, " Magic: ", InpMagicNumber);
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   IndicatorRelease(handleFastEMA);
   IndicatorRelease(handleSlowEMA);
   IndicatorRelease(handleATR);
   if(handleADX != INVALID_HANDLE)        IndicatorRelease(handleADX);
   if(handleHTFFastEMA != INVALID_HANDLE) IndicatorRelease(handleHTFFastEMA);
   if(handleHTFSlowEMA != INVALID_HANDLE) IndicatorRelease(handleHTFSlowEMA);
}

//+------------------------------------------------------------------+
void OnTick()
{
   // 1. Manage open positions every tick
   if(InpUseBreakeven)    CheckAutoBreakeven();
   if(InpUseTrailingStop) ApplyTrailingStop();

   // 2. New bar: evaluate crossover on closed bars
   datetime currentBarTime = iTime(_Symbol, _Period, 0);
   if(currentBarTime != 0 && currentBarTime != lastBarTime)
   {
      lastBarTime   = currentBarTime;
      pendingSignal = 0;
      EvaluateNewBar();
   }

   // 3. Retry pending entry on each tick of this bar (e.g. spread was too wide at bar open)
   if(pendingSignal != 0)
      TryPendingEntry();
}

//+------------------------------------------------------------------+
//| Evaluate crossover + entry filters once per bar                  |
//+------------------------------------------------------------------+
void EvaluateNewBar()
{
   double fastEMA[], slowEMA[], atr[];
   ArraySetAsSeries(fastEMA, true);
   ArraySetAsSeries(slowEMA, true);
   ArraySetAsSeries(atr, true);

   if(CopyBuffer(handleFastEMA, 0, 1, 2, fastEMA) < 2) return;
   if(CopyBuffer(handleSlowEMA, 0, 1, 2, slowEMA) < 2) return;
   if(CopyBuffer(handleATR, 0, 1, 1, atr) < 1) return;

   bool buySignal  = (fastEMA[1] < slowEMA[1]) && (fastEMA[0] > slowEMA[0]);
   bool sellSignal = (fastEMA[1] > slowEMA[1]) && (fastEMA[0] < slowEMA[0]);
   if(!buySignal && !sellSignal) return;

   // EXIT FIRST: a reverse crossover closes the opposite position regardless of entry filters
   CloseOppositePositions(buySignal ? POSITION_TYPE_SELL : POSITION_TYPE_BUY);

   // ENTRY FILTERS (only gate new entries)
   if(buySignal && !InpAllowBuy)   { Print("[Emmy Filter] BUY disabled.");  return; }
   if(sellSignal && !InpAllowSell) { Print("[Emmy Filter] SELL disabled."); return; }

   if(InpUseSession)
   {
      MqlDateTime t;
      TimeToStruct(TimeCurrent(), t);
      if(t.hour < InpSessionStartHour || t.hour >= InpSessionEndHour)
      {
         Print("[Emmy Filter] Outside session hours.");
         return;
      }
   }

   if(InpUseADXFilter)
   {
      double adx[];
      ArraySetAsSeries(adx, true);
      if(CopyBuffer(handleADX, 0, 1, 1, adx) < 1) return;
      if(adx[0] < InpMinADX)
      {
         Print("[Emmy Filter] ADX ", DoubleToString(adx[0], 1), " below ", DoubleToString(InpMinADX, 1), " - ranging.");
         return;
      }
   }

   if(InpUseHTFFilter)
   {
      double htfFast[], htfSlow[];
      ArraySetAsSeries(htfFast, true);
      ArraySetAsSeries(htfSlow, true);
      if(CopyBuffer(handleHTFFastEMA, 0, 1, 1, htfFast) < 1 ||
         CopyBuffer(handleHTFSlowEMA, 0, 1, 1, htfSlow) < 1) return;

      if(buySignal && htfFast[0] < htfSlow[0])  { Print("[Emmy Filter] BUY ignored - HTF bearish.");  return; }
      if(sellSignal && htfFast[0] > htfSlow[0]) { Print("[Emmy Filter] SELL ignored - HTF bullish."); return; }
   }

   pendingSignal = buySignal ? 1 : -1;
   pendingATR    = atr[0];
}

//+------------------------------------------------------------------+
//| Try to enter on a pending signal; spread is checked per tick     |
//+------------------------------------------------------------------+
void TryPendingEntry()
{
   // One position per symbol/magic: anything still open here is same-direction
   if(HasAnyPosition())
   {
      pendingSignal = 0;
      return;
   }

   if(InpMaxSpread > 0)
   {
      int spread = (int)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
      if(spread > InpMaxSpread) return; // keep pending, retry next tick
   }

   ENUM_ORDER_TYPE type = (pendingSignal > 0) ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   ExecuteOrder(type, pendingATR);
   pendingSignal = 0; // one attempt per signal once spread is acceptable
}

//+------------------------------------------------------------------+
//| Lot sizing + order                                               |
//+------------------------------------------------------------------+
bool ExecuteOrder(ENUM_ORDER_TYPE orderType, double atrVal)
{
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   int digits   = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   if(point <= 0.0 || atrVal <= 0.0) return false;

   double minStopsPts = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);

   // SL from ATR, optional hard cap, broker min-stops floor
   double slPts = (atrVal * InpATRSLMultiplier) / point;
   if(InpMaxSLPoints > 0) slPts = MathMin(slPts, (double)InpMaxSLPoints);
   slPts = MathMax(slPts, minStopsPts + 10.0);
   double slDistance = slPts * point;

   // Lots from risk % at the ACTUAL stop distance
   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double riskAmount = equity * (InpRiskPercent / 100.0);
   double tickSize   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickValue  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double volumeStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double minLot     = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot     = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);

   if(tickSize <= 0.0 || tickValue <= 0.0 || volumeStep <= 0.0) return false;

   double riskPerLot = (slDistance / tickSize) * tickValue;
   if(riskPerLot <= 0.0) return false;

   double lots = MathFloor((riskAmount / riskPerLot) / volumeStep) * volumeStep;
   lots = MathMax(minLot, MathMin(maxLot, lots));

   // Guard: don't let the minimum lot silently over-risk the account
   double actualRisk = lots * riskPerLot;
   if(actualRisk > riskAmount * InpMaxRiskOverrun)
   {
      Print("[Emmy Risk] Skipped - min lot risks ", DoubleToString(actualRisk, 2),
            " vs target ", DoubleToString(riskAmount, 2));
      return false;
   }

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double openPrice = (orderType == ORDER_TYPE_BUY) ? ask : bid;
   double dir = (orderType == ORDER_TYPE_BUY) ? 1.0 : -1.0;

   double slPrice = NormalizeDouble(openPrice - dir * slDistance, digits);

   double tpPrice = 0.0;
   double tpDistance = 0.0;
   if(InpTPPoints > 0)
      tpDistance = MathMax((double)InpTPPoints, minStopsPts + 10.0) * point;
   else if(InpATRTPMultiplier > 0.0)
      tpDistance = MathMax(atrVal * InpATRTPMultiplier, (minStopsPts + 10.0) * point);
   if(tpDistance > 0.0)
      tpPrice = NormalizeDouble(openPrice + dir * tpDistance, digits);

   bool ok = (orderType == ORDER_TYPE_BUY)
             ? trade.Buy(lots, _Symbol, openPrice, slPrice, tpPrice, InpTradeComment)
             : trade.Sell(lots, _Symbol, openPrice, slPrice, tpPrice, InpTradeComment);

   if(!ok)
   {
      Print("[Emmy Error] Order failed. Retcode: ", trade.ResultRetcode(), " ", trade.ResultRetcodeDescription());
      return false;
   }

   string msg = StringFormat("[Emmy EMA %s]\\nSymbol: %s\\nLot: %s\\nEntry: %s\\nSL: %s\\nTP: %s",
                             (orderType == ORDER_TYPE_BUY ? "Buy" : "Sell"), _Symbol,
                             DoubleToString(lots, 2), DoubleToString(openPrice, digits),
                             DoubleToString(slPrice, digits), DoubleToString(tpPrice, digits));
   SendTelegramAlert(msg);
   return true;
}

//+------------------------------------------------------------------+
//| Current ATR (last closed bar), price units                        |
//+------------------------------------------------------------------+
double CurrentATR()
{
   double a[];
   ArraySetAsSeries(a, true);
   if(CopyBuffer(handleATR, 0, 1, 1, a) < 1) return 0.0;
   return a[0];
}

//+------------------------------------------------------------------+
//| Breakeven (locks entry +/- spread + buffer)                      |
//+------------------------------------------------------------------+
void CheckAutoBreakeven()
{
   double point  = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   int    digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   if(point <= 0.0) return;

   double atr = CurrentATR();
   double beTriggerDist = (InpBEATRMult > 0.0 && atr > 0.0) ? InpBEATRMult * atr
                                                             : InpBreakevenPts * point;
   if(beTriggerDist <= 0.0) return;

   double minStopsDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double spreadDist   = (double)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) * point;
   double bufferDist   = spreadDist + InpBEBufferPts * point;

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket <= 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol ||
         PositionGetInteger(POSITION_MAGIC) != (long)InpMagicNumber) continue;

      double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
      double currentSL = PositionGetDouble(POSITION_SL);
      double currentTP = PositionGetDouble(POSITION_TP);
      ENUM_POSITION_TYPE posType = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);

      if(posType == POSITION_TYPE_BUY)
      {
         double bid     = SymbolInfoDouble(_Symbol, SYMBOL_BID);
         double bePrice = NormalizeDouble(openPrice + bufferDist, digits);
         if((bid - openPrice) >= beTriggerDist &&
            (bid - bePrice) > minStopsDist &&
            (currentSL == 0.0 || currentSL < bePrice))
         {
            if(trade.PositionModify(ticket, bePrice, currentTP))
               Print("[Emmy] Breakeven applied to BUY #", ticket);
         }
      }
      else if(posType == POSITION_TYPE_SELL)
      {
         double ask     = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         double bePrice = NormalizeDouble(openPrice - bufferDist, digits);
         if((openPrice - ask) >= beTriggerDist &&
            (bePrice - ask) > minStopsDist &&
            (currentSL == 0.0 || currentSL > bePrice))
         {
            if(trade.PositionModify(ticket, bePrice, currentTP))
               Print("[Emmy] Breakeven applied to SELL #", ticket);
         }
      }
   }
}

//+------------------------------------------------------------------+
//| Trailing stop (starts once breakeven trigger distance is reached) |
//+------------------------------------------------------------------+
void ApplyTrailingStop()
{
   double point  = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   int    digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   if(point <= 0.0) return;

   double atr = CurrentATR();
   double minStopsDist   = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double trailStartDist = (InpBEATRMult > 0.0 && atr > 0.0) ? InpBEATRMult * atr
                                                              : InpBreakevenPts * point;
   double rawTrail       = (InpTrailATRMult > 0.0 && atr > 0.0) ? InpTrailATRMult * atr
                                                                 : InpTrailingStopPts * point;
   if(rawTrail <= 0.0) return;
   double trailDist = MathMax(rawTrail, minStopsDist + 10.0 * point);
   double stepDist  = MathMax(0, InpTrailingStepPts) * point;

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket <= 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol ||
         PositionGetInteger(POSITION_MAGIC) != (long)InpMagicNumber) continue;

      double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
      double currentSL = PositionGetDouble(POSITION_SL);
      double currentTP = PositionGetDouble(POSITION_TP);
      ENUM_POSITION_TYPE posType = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);

      if(posType == POSITION_TYPE_BUY)
      {
         double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
         if((bid - openPrice) >= trailStartDist)
         {
            double newSL = NormalizeDouble(bid - trailDist, digits);
            if(newSL > openPrice && (bid - newSL) > minStopsDist &&
               (currentSL == 0.0 || newSL >= currentSL + stepDist))
            {
               if(trade.PositionModify(ticket, newSL, currentTP))
                  Print("[Emmy] Trail SL -> ", newSL, " BUY #", ticket);
            }
         }
      }
      else if(posType == POSITION_TYPE_SELL)
      {
         double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         if((openPrice - ask) >= trailStartDist)
         {
            double newSL = NormalizeDouble(ask + trailDist, digits);
            if(newSL < openPrice && (newSL - ask) > minStopsDist &&
               (currentSL == 0.0 || newSL <= currentSL - stepDist))
            {
               if(trade.PositionModify(ticket, newSL, currentTP))
                  Print("[Emmy] Trail SL -> ", newSL, " SELL #", ticket);
            }
         }
      }
   }
}

//+------------------------------------------------------------------+
//| Helpers                                                          |
//+------------------------------------------------------------------+
bool HasAnyPosition()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(PositionGetTicket(i) > 0 &&
         PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
         return true;
   }
   return false;
}

void CloseOppositePositions(ENUM_POSITION_TYPE oppositeType)
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket <= 0) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber &&
         PositionGetInteger(POSITION_TYPE) == oppositeType)
      {
         if(trade.PositionClose(ticket))
            Print("[Emmy] Closed opposite position #", ticket, " on reverse crossover.");
         else
            Print("[Emmy Error] Failed to close #", ticket, " Retcode: ", trade.ResultRetcode());
      }
   }
}

//+------------------------------------------------------------------+
//| Telegram (synchronous WebRequest, short timeout; skipped in tester)|
//+------------------------------------------------------------------+
void SendTelegramAlert(string message)
{
   if(!InpSendTelegram || MQLInfoInteger(MQL_TESTER) || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   if(StringLen(InpTelegramToken) == 0 || StringLen(InpTelegramChatID) == 0) return;

   string url = "https://api.telegram.org/bot" + InpTelegramToken + "/sendMessage";

   StringReplace(message, "\\\\", "/");
   StringReplace(message, "\\"", "'");
   StringReplace(message, "\\n", "\\\\n");

   string body = "{\\"chat_id\\":\\"" + InpTelegramChatID + "\\",\\"text\\":\\"" + message + "\\"}";

   char postData[];
   char resultData[];
   string resultHeaders;

   int len = StringToCharArray(body, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0) ArrayResize(postData, len - 1);

   string headers = "Content-Type: application/json\\r\\n";
   int res = WebRequest("POST", url, headers, 3000, postData, resultData, resultHeaders);

   if(res != 200)
      Print("[Telegram Error] HTTP ", res, " | MT5 Error: ", GetLastError(),
            " (whitelist https://api.telegram.org in Tools > Options > Expert Advisors)");
}
//+------------------------------------------------------------------+`;

const EMMY_RICHIE_EA_CODE = `//+------------------------------------------------------------------+
//|                                           Emmy_Richie_EA.mq5     |
//|                                  Copyright 2026, Mel de Bruyn    |
//|                                      https://www.mldebruyn.com   |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Mel de Bruyn"
#property link      "https://www.mldebruyn.com"
#property version   "1.02"
#property description "The Richie Strategy: Liquidity Sweep & J-Hook Reversal EA"

#include <Trade\\Trade.mqh>

//--- Enums
enum ENUM_RISK_MODE
  {
   RISK_PERCENT, // Risk % of Equity
   FIXED_LOT     // Fixed Lot Size
  };

//--- Input Groups
input group "=== Risk Management ==="
input ENUM_RISK_MODE InpRiskMode        = RISK_PERCENT; // Risk Calculation Mode
input double         InpRiskPercent     = 2.0;          // Risk % per Trade
input double         InpFixedLot        = 0.10;         // Fixed Lot Size
input double         InpMaxDailyLoss    = 20.0;         // Daily Circuit Breaker Max Loss ($)
input double         InpTargetRR        = 2.5;          // Risk-to-Reward Ratio (TP = SL * RR)
input ulong          InpMagicNumber     = 1004;         // Unique Magic Number

input group "=== Strategy Parameters ==="
input int            InpEmaPeriod       = 200;          // Macro Trend EMA Period
input int            InpSwingBars       = 15;           // Lookback Bars for Swing Low/High
input double         InpMinSweepPoints  = 10.0;         // Min Sweep Depth (Points)
input double         InpMaxSweepPoints  = 200.0;        // Max Sweep Depth (Points)
input bool           InpDebugLogs       = true;         // Print Filter/Skip Reasons to Experts Log

input group "=== Time Filter (Beast Mode) ==="
input bool           InpUseTimeFilter   = false;        // Enable Time Window Filter
input int            InpStartHour       = 11;           // Start Hour (Server Time, 0-23)
input int            InpEndHour         = 13;           // End Hour (Server Time, 0-23)

input group "=== Telegram Alerts ==="
input bool           InpSendTelegram    = true;         // Send Telegram Notifications
input string         InpTelegramToken   = "";           // Bot Token
input string         InpTelegramChatID  = "";           // Chat ID

//--- Global Variables
CTrade         trade;
int            handleEMA;
datetime       lastBarTime;
double         dailyStartEquity;
datetime       lastDailyReset;
bool           circuitAlertSent;

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagicNumber);

   handleEMA = iMA(_Symbol, _Period, InpEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   if(handleEMA == INVALID_HANDLE)
     {
      Print("[Error] Failed to initialize EMA indicator handle.");
      return(INIT_FAILED);
     }

   dailyStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   lastDailyReset   = TimeCurrent();
   lastBarTime      = 0;
   circuitAlertSent = false;

   SendTelegramAlert("Emmy Richie EA v1.02 loaded on " + _Symbol + " (" + EnumToString(_Period) + ")");
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   IndicatorRelease(handleEMA);
  }

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
  {
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   double bid   = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(point <= 0.0 || bid <= 0.0)
      return;

   // 1. Daily Circuit Breaker Check
   ResetDailyTrackerIfNeeded();
   if(IsCircuitBreakerTripped())
      return;

   // 2. Bar Open Trigger Check
   datetime currentBarTime = iTime(_Symbol, _Period, 0);
   if(currentBarTime == 0 || currentBarTime == lastBarTime)
      return;
   lastBarTime = currentBarTime;

   // 3. Time Filter Check
   if(InpUseTimeFilter)
     {
      MqlDateTime dt;
      if(!TimeToStruct(TimeCurrent(), dt))
         return;

      bool inWindow = false;
      if(InpStartHour < InpEndHour)
         inWindow = (dt.hour >= InpStartHour && dt.hour < InpEndHour);
      else if(InpStartHour > InpEndHour)
         inWindow = (dt.hour >= InpStartHour || dt.hour < InpEndHour);
      else
         inWindow = true;

      if(!inWindow)
        {
         if(InpDebugLogs)
            Print("[Richie Skip] Outside time window (", dt.hour, ":00). Allowed: ", InpStartHour, "-", InpEndHour);
         return;
        }
     }

   // 4. Position Check (1 open position per symbol + magic number)
   if(HasOpenPosition())
     {
      if(InpDebugLogs)
         Print("[Richie Skip] Already have an open position for magic ", InpMagicNumber, " on ", _Symbol);
      return;
     }

   // 5. Pattern Logic Execution
   int signal = CheckRichiePattern(point);
   if(signal == 1)
      ExecuteBuyOrder(point);
   else if(signal == -1)
      ExecuteSellOrder(point);
  }

//+------------------------------------------------------------------+
//| Pattern Recognition: "The Richie" Setup                          |
//+------------------------------------------------------------------+
int CheckRichiePattern(double point)
  {
   int neededBars = MathMax(InpSwingBars + 5, 10);
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   if(CopyRates(_Symbol, _Period, 0, neededBars, rates) < neededBars)
      return 0;

   double ema[];
   ArraySetAsSeries(ema, true);
   if(CopyBuffer(handleEMA, 0, 0, 2, ema) < 2)
      return 0;

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);

   // --- BULLISH RICHIE SETUP ---
   if(rates[1].close > ema[1])
     {
      double swingLow = rates[2].low;
      int swingLowIdx = 2;

      for(int i = 3; i < InpSwingBars; i++)
        {
         if(rates[i].low < swingLow)
           {
            swingLow = rates[i].low;
            swingLowIdx = i;
           }
        }

      double swingHigh = 0.0;
      for(int j = 2; j < swingLowIdx; j++)
        {
         if(rates[j].high > swingHigh)
            swingHigh = rates[j].high;
        }

      double sweepDepthPoints = (swingLow - rates[1].low) / point;
      bool isSweep = (rates[1].low < swingLow) &&
                     (sweepDepthPoints >= InpMinSweepPoints) &&
                     (sweepDepthPoints <= InpMaxSweepPoints) &&
                     (rates[1].close > swingLow);

      bool isJHookBreak = (swingHigh > 0.0) && (rates[0].close > swingHigh || ask > swingHigh);

      if(isSweep && isJHookBreak)
         return 1;
     }

   // --- BEARISH RICHIE SETUP ---
   if(rates[1].close < ema[1])
     {
      double swingHigh = rates[2].high;
      int swingHighIdx = 2;

      for(int i = 3; i < InpSwingBars; i++)
        {
         if(rates[i].high > swingHigh)
           {
            swingHigh = rates[i].high;
            swingHighIdx = i;
           }
        }

      double swingLow = rates[2].low;
      for(int j = 2; j < swingHighIdx; j++)
        {
         if(rates[j].low < swingLow)
            swingLow = rates[j].low;
        }

      double sweepDepthPoints = (rates[1].high - swingHigh) / point;
      bool isSweep = (rates[1].high > swingHigh) &&
                     (sweepDepthPoints >= InpMinSweepPoints) &&
                     (sweepDepthPoints <= InpMaxSweepPoints) &&
                     (rates[1].close < swingHigh);

      bool isJHookBreak = (rates[0].close < swingLow || bid < swingLow);

      if(isSweep && isJHookBreak)
         return -1;
     }

   return 0;
  }

//+------------------------------------------------------------------+
//| Execute Buy Order                                                |
//+------------------------------------------------------------------+
void ExecuteBuyOrder(double point)
  {
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   if(CopyRates(_Symbol, _Period, 1, 2, rates) < 2)
      return;

   double slPrice = MathMin(rates[1].low, rates[2].low);
   double slDistancePoints = (ask - slPrice) / point;

   double minStopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   if(slDistancePoints < minStopsLevel + 20.0)
      slDistancePoints = minStopsLevel + 20.0;

   slPrice = NormalizeDouble(ask - (slDistancePoints * point), _Digits);
   double tpPrice = (InpTargetRR > 0.0) ? NormalizeDouble(ask + (slDistancePoints * InpTargetRR * point), _Digits) : 0.0;
   double lotSize = CalculateLotSize(slDistancePoints, point);

   if(trade.Buy(lotSize, _Symbol, ask, slPrice, tpPrice, "Richie Buy"))
     {
      string msg = "[Richie Buy Triggered]\\nSymbol: " + _Symbol +
                   "\\nLot: " + DoubleToString(lotSize, 2) +
                   "\\nEntry: " + DoubleToString(ask, _Digits) +
                   "\\nSL: " + DoubleToString(slPrice, _Digits) +
                   "\\nTP: " + DoubleToString(tpPrice, _Digits);
      SendTelegramAlert(msg);
     }
  }

//+------------------------------------------------------------------+
//| Execute Sell Order                                               |
//+------------------------------------------------------------------+
void ExecuteSellOrder(double point)
  {
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   if(CopyRates(_Symbol, _Period, 1, 2, rates) < 2)
      return;

   double slPrice = MathMax(rates[1].high, rates[2].high);
   double slDistancePoints = (slPrice - bid) / point;

   double minStopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL);
   if(slDistancePoints < minStopsLevel + 20.0)
      slDistancePoints = minStopsLevel + 20.0;

   slPrice = NormalizeDouble(bid + (slDistancePoints * point), _Digits);
   double tpPrice = (InpTargetRR > 0.0) ? NormalizeDouble(bid - (slDistancePoints * InpTargetRR * point), _Digits) : 0.0;
   double lotSize = CalculateLotSize(slDistancePoints, point);

   if(trade.Sell(lotSize, _Symbol, bid, slPrice, tpPrice, "Richie Sell"))
     {
      string msg = "[Richie Sell Triggered]\\nSymbol: " + _Symbol +
                   "\\nLot: " + DoubleToString(lotSize, 2) +
                   "\\nEntry: " + DoubleToString(bid, _Digits) +
                   "\\nSL: " + DoubleToString(slPrice, _Digits) +
                   "\\nTP: " + DoubleToString(tpPrice, _Digits);
      SendTelegramAlert(msg);
     }
  }

//+------------------------------------------------------------------+
//| Dynamic Lot Size Calculation with Zero-Divide Protection        |
//+------------------------------------------------------------------+
double CalculateLotSize(double slPoints, double point)
  {
   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(lotStep <= 0.0) lotStep = 0.01;

   if(InpRiskMode == FIXED_LOT)
     {
      double fixedLots = MathFloor(InpFixedLot / lotStep) * lotStep;
      return NormalizeDouble(MathMax(minLot, MathMin(maxLot, fixedLots)), 2);
     }

   if(slPoints <= 0.0) slPoints = 100.0;

   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);

   if(point <= 0.0 || tickSize <= 0.0 || tickValue <= 0.0)
      return minLot;

   double riskAmount = AccountInfoDouble(ACCOUNT_EQUITY) * (InpRiskPercent / 100.0);
   double lossPerLot = (slPoints * point / tickSize) * tickValue;

   if(lossPerLot <= 0.0)
      return minLot;

   double lot = riskAmount / lossPerLot;
   lot = MathFloor(lot / lotStep) * lotStep;
   if(lot < minLot) lot = minLot;
   if(lot > maxLot) lot = maxLot;

   return NormalizeDouble(lot, 2);
  }

//+------------------------------------------------------------------+
//| Daily Circuit Breaker Management                                 |
//+------------------------------------------------------------------+
void ResetDailyTrackerIfNeeded()
  {
   MqlDateTime nowStruct, lastStruct;
   TimeToStruct(TimeCurrent(), nowStruct);
   TimeToStruct(lastDailyReset, lastStruct);

   if(nowStruct.day != lastStruct.day || nowStruct.mon != lastStruct.mon || nowStruct.year != lastStruct.year)
     {
      dailyStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
      lastDailyReset   = TimeCurrent();
      circuitAlertSent = false;
     }
  }

bool IsCircuitBreakerTripped()
  {
   double currentEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   double dailyPL = currentEquity - dailyStartEquity;

   if(dailyPL <= -InpMaxDailyLoss)
     {
      if(!circuitAlertSent)
        {
         Print("[Circuit Breaker] Daily loss limit exceeded: $", DoubleToString(dailyPL, 2), ". Trading halted.");
         circuitAlertSent = true;
        }
      return true;
     }
   return false;
  }

bool HasOpenPosition()
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0)
        {
         if(PositionGetString(POSITION_SYMBOL) == _Symbol &&
            PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
            return true;
        }
     }
   return false;
  }

//+------------------------------------------------------------------+
//| Telegram Alert Dispatcher                                        |
//+------------------------------------------------------------------+
void SendTelegramAlert(string message)
  {
   if(!InpSendTelegram || StringLen(InpTelegramToken) == 0 || StringLen(InpTelegramChatID) == 0)
      return;

   string url = "https://api.telegram.org/bot" + InpTelegramToken + "/sendMessage";

   StringReplace(message, "\\"", "'");
   StringReplace(message, "\\n", "\\\\n");

   string body = "{\\"chat_id\\":\\"" + InpTelegramChatID + "\\",\\"text\\":\\"" + message + "\\"}";

   char postData[];
   char resultData[];
   string resultHeaders;

   StringToCharArray(body, postData, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(postData, ArraySize(postData) - 1);

   string headers = "Content-Type: application/json\\r\\n";
   int res = WebRequest("POST", url, headers, 10000, postData, resultData, resultHeaders);

   if(res != 200)
     {
      Print("[Telegram Error] Alert dispatch failed. HTTP Code: ", res, " | MT5 Error: ", GetLastError());
     }
  }
//+------------------------------------------------------------------+`;

const EMMY_SCALPER_CODE = `//+------------------------------------------------------------------+
//|                                                 Emmy Scalper.mq5 |
//|                                  Copyright 2026, Mel de Bruyn    |
//+------------------------------------------------------------------+
#property copyright "Mel de Bruyn"
#property link      ""
#property version   "1.03"
#property strict

#include <Trade\\Trade.mqh>
CTrade trade;

//--- 1. STRATEGY PARAMETERS
input group "--- Strategy Parameters ---"
input int    InpFastEMAPeriod     = 9;      // Fast EMA Period
input int    InpSlowEMAPeriod     = 21;     // Slow EMA Period
input int    InpTrendEMAPeriod    = 200;    // Trend Filter EMA Period
input int    InpATRPeriod         = 14;     // ATR Period
input double InpATRSLMultiplier   = 1.5;    // ATR Stop Loss Multiplier
input double InpRiskRewardRatio   = 2.0;    // Risk to Reward Ratio

//--- 2. SESSION TIME FILTER PARAMETERS
input group "--- Session Time Filter ---"
input bool   InpUseTimeFilter     = true;   // Enable Time Filter
input int    InpStartHour         = 8;      // Start Hour (Server Time, 0-23)
input int    InpEndHour           = 17;     // End Hour (Server Time, 0-23)

//--- 3. RISK AND LOT SIZING PARAMETERS
input group "--- Risk & Lot Sizing ---"
input bool   InpUseEquityRisk     = true;   // Use Percentage of Equity Risk
input double InpRiskPerTrade      = 1.0;    // Risk Per Trade (%)
input double InpFixedLotSize      = 0.10;   // Fixed Lot Size (if Equity Risk disabled)
input int    InpMaxSpread         = 30;     // Max Allowed Spread (Points, 0 = Off)

//--- 4. DAILY CIRCUIT BREAKERS
input group "--- Daily Circuit Breakers ---"
input double InpMaxDailyProfit    = 100.0;  // Max Daily Profit Target ($)
input double InpMaxDailyLoss      = 50.0;   // Max Daily Loss Limit ($)
input bool   InpCloseOnCircuit    = true;   // Close Positions When Target/Loss Reached

//--- 5. SYSTEM & TELEGRAM NOTIFICATIONS
input group "--- System & Telegram ---"
input ulong  InpMagicNumber       = 777101; // Magic Number
input bool   InpSendTelegram      = true;   // Enable Telegram Alerts
input string InpTelegramToken     = "";     // Telegram Bot Token
input string InpTelegramChatID    = "";     // Telegram Chat ID

//--- Global Handles & Variables
int      h_fast_ema, h_slow_ema, h_trend_ema, h_atr;
datetime g_lastBarTime = 0;
double   g_dayStartEquity = 0.0;
int      g_currentDay = -1;
bool     g_circuitAlertSent = false;

//+------------------------------------------------------------------+
//| Helper: URL-encode text for Telegram                             |
//+------------------------------------------------------------------+
string UrlEncode(string text)
{
   StringReplace(text, "%", "%25");
   StringReplace(text, " ", "%20");
   StringReplace(text, "\\n", "%0A");
   StringReplace(text, "#", "%23");
   StringReplace(text, "&", "%26");
   StringReplace(text, "=", "%3D");
   StringReplace(text, "+", "%2B");
   return text;
}

//+------------------------------------------------------------------+
//| Helper: Send Telegram alert (skipped in Strategy Tester)         |
//+------------------------------------------------------------------+
void SendTelegramAlert(string message)
{
   if(!InpSendTelegram) return;
   if(MQLInfoInteger(MQL_TESTER) || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   if(InpTelegramToken == "" || InpTelegramChatID == "") return;

   string url = "https://api.telegram.org/bot" + InpTelegramToken + "/sendMessage";
   string headers = "Content-Type: application/x-www-form-urlencoded\\r\\n";
   string postData = "chat_id=" + InpTelegramChatID + "&text=" + UrlEncode(message);

   char data[];
   char result[];
   string resultHeaders;

   StringToCharArray(postData, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(ArraySize(data) > 0)
      ArrayResize(data, ArraySize(data) - 1);

   ResetLastError();
   int res = WebRequest("POST", url, headers, 3000, data, result, resultHeaders);
   if(res != 200)
   {
      PrintFormat("Telegram WebRequest failed. HTTP=%d, Error=%d", res, GetLastError());
   }
}

//+------------------------------------------------------------------+
//| Helper: Prevent duplicate open positions on symbol/magic         |
//+------------------------------------------------------------------+
bool HasOpenPosition()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0 &&
         PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
      {
         return true;
      }
   }
   return false;
}

//+------------------------------------------------------------------+
//| Helper: Check daily profit/loss circuit breaker                  |
//+------------------------------------------------------------------+
bool IsDailyCircuitHit(const MqlDateTime &dt)
{
   if(g_currentDay != dt.day || g_dayStartEquity <= 0.0)
   {
      g_currentDay = dt.day;
      g_dayStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
      g_circuitAlertSent = false;
   }

   double dailyPL = AccountInfoDouble(ACCOUNT_EQUITY) - g_dayStartEquity;
   bool hitProfit = (InpMaxDailyProfit > 0.0 && dailyPL >= InpMaxDailyProfit);
   bool hitLoss   = (InpMaxDailyLoss > 0.0 && dailyPL <= -InpMaxDailyLoss);

   if(hitProfit || hitLoss)
   {
      if(InpCloseOnCircuit)
      {
         for(int i = PositionsTotal() - 1; i >= 0; i--)
         {
            ulong ticket = PositionGetTicket(i);
            if(ticket > 0 &&
               PositionGetString(POSITION_SYMBOL) == _Symbol &&
               PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
            {
               trade.PositionClose(ticket);
            }
         }
      }

      if(!g_circuitAlertSent)
      {
         string reason = hitProfit ? "DAILY PROFIT TARGET HIT" : "DAILY LOSS LIMIT HIT";
         SendTelegramAlert("Emmy Scalper (" + _Symbol + "): " + reason +
                           " | Daily P/L: $" + DoubleToString(dailyPL, 2));
         g_circuitAlertSent = true;
      }
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| Helper: Calculate lot size from risk or fixed lot input          |
//+------------------------------------------------------------------+
double GetOrderLots(double slDistance)
{
   double step   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(step <= 0.0) step = 0.01;

   double lots = InpFixedLotSize;
   if(InpUseEquityRisk)
   {
      double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
      double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
      double riskMoney = AccountInfoDouble(ACCOUNT_EQUITY) * (InpRiskPerTrade / 100.0);

      if(slDistance > 0.0 && tickSize > 0.0 && tickValue > 0.0)
      {
         double lossPerLot = (slDistance / tickSize) * tickValue;
         if(lossPerLot > 0.0)
            lots = riskMoney / lossPerLot;
      }
   }

   lots = MathFloor(lots / step) * step;
   return NormalizeDouble(MathMax(minLot, MathMin(maxLot, lots)), 2);
}

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);

   h_fast_ema  = iMA(_Symbol, _Period, InpFastEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   h_slow_ema  = iMA(_Symbol, _Period, InpSlowEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   h_trend_ema = iMA(_Symbol, _Period, InpTrendEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   h_atr       = iATR(_Symbol, _Period, InpATRPeriod);

   if(h_fast_ema == INVALID_HANDLE || h_slow_ema == INVALID_HANDLE ||
      h_trend_ema == INVALID_HANDLE || h_atr == INVALID_HANDLE)
   {
      Print("Error initializing indicator handles.");
      return INIT_FAILED;
   }

   g_dayStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   g_circuitAlertSent = false;
   g_lastBarTime = 0;

   MqlDateTime dt;
   if(TimeToStruct(TimeCurrent(), dt))
      g_currentDay = dt.day;

   if(InpSendTelegram && (InpTelegramToken == "" || InpTelegramChatID == ""))
   {
      Print("Warning: Telegram notifications enabled but token or Chat ID is missing.");
   }
   else
   {
      SendTelegramAlert("Emmy Scalper v1.03 Loaded on " + _Symbol);
   }

   Print("Emmy Scalper v1.03 successfully initialized.");
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   IndicatorRelease(h_fast_ema);
   IndicatorRelease(h_slow_ema);
   IndicatorRelease(h_trend_ema);
   IndicatorRelease(h_atr);
}

//+------------------------------------------------------------------+
//| Check if current server time is within allowed session hours     |
//+------------------------------------------------------------------+
bool IsWithinTradingHours(const MqlDateTime &dt)
{
   if(!InpUseTimeFilter) return true;

   if(InpStartHour < InpEndHour)
      return (dt.hour >= InpStartHour && dt.hour < InpEndHour);
   else if(InpStartHour > InpEndHour)
      return (dt.hour >= InpStartHour || dt.hour < InpEndHour);

   return true;
}

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
{
   MqlDateTime dt;
   if(!TimeToStruct(TimeCurrent(), dt)) return;

   if(IsDailyCircuitHit(dt))
      return;

   if(!IsWithinTradingHours(dt))
      return;

   datetime barTime = iTime(_Symbol, _Period, 0);
   if(barTime == 0 || barTime == g_lastBarTime)
      return;

   if(BarsCalculated(h_fast_ema) < 2 || BarsCalculated(h_slow_ema) < 2 ||
      BarsCalculated(h_trend_ema) < 1 || BarsCalculated(h_atr) < 1)
      return;

   // Mark bar processed immediately so non-signal ticks do not re-run CopyBuffer
   g_lastBarTime = barTime;

   if(HasOpenPosition())
      return;

   int currentSpread = (int)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   if(InpMaxSpread > 0 && currentSpread > InpMaxSpread)
      return;

   double fastBuf[], slowBuf[], trendBuf[], atrBuf[];
   ArraySetAsSeries(fastBuf, true);
   ArraySetAsSeries(slowBuf, true);
   ArraySetAsSeries(trendBuf, true);
   ArraySetAsSeries(atrBuf, true);

   if(CopyBuffer(h_fast_ema, 0, 1, 2, fastBuf) < 2) return;
   if(CopyBuffer(h_slow_ema, 0, 1, 2, slowBuf) < 2) return;
   if(CopyBuffer(h_trend_ema, 0, 1, 1, trendBuf) < 1) return;
   if(CopyBuffer(h_atr, 0, 1, 1, atrBuf) < 1) return;

   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   double minStops = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double safeMinDist = minStops + (2.0 * point);

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);

   double slDist = MathMax(atrBuf[0] * InpATRSLMultiplier, safeMinDist);
   double tpDist = (InpRiskRewardRatio > 0.0) ? MathMax(slDist * InpRiskRewardRatio, safeMinDist) : 0.0;
   if(slDist <= 0.0) return;

   bool bullCross = (fastBuf[1] <= slowBuf[1]) && (fastBuf[0] > slowBuf[0]) && (ask > trendBuf[0]);
   bool bearCross = (fastBuf[1] >= slowBuf[1]) && (fastBuf[0] < slowBuf[0]) && (bid < trendBuf[0]);

   if(bullCross)
   {
      double lots = GetOrderLots(slDist);
      double sl = NormalizeDouble(ask - slDist, digits);
      double tp = (tpDist > 0.0) ? NormalizeDouble(ask + tpDist, digits) : 0.0;
      if(trade.Buy(lots, _Symbol, ask, sl, tp, "Emmy Scalper v1.03"))
      {
         SendTelegramAlert("Emmy Scalper BUY " + _Symbol + " @ " + DoubleToString(ask, digits) +
                           " | Lots: " + DoubleToString(lots, 2));
      }
      else
      {
         PrintFormat("BUY failed: %d - %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
      }
   }
   else if(bearCross)
   {
      double lots = GetOrderLots(slDist);
      double sl = NormalizeDouble(bid + slDist, digits);
      double tp = (tpDist > 0.0) ? NormalizeDouble(bid - tpDist, digits) : 0.0;
      if(trade.Sell(lots, _Symbol, bid, sl, tp, "Emmy Scalper v1.03"))
      {
         SendTelegramAlert("Emmy Scalper SELL " + _Symbol + " @ " + DoubleToString(bid, digits) +
                           " | Lots: " + DoubleToString(lots, 2));
      }
      else
      {
         PrintFormat("SELL failed: %d - %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
      }
   }
}
//+------------------------------------------------------------------+`;

const EMMY_NASDAQ_EA_CODE = `//+------------------------------------------------------------------+
//|                                             Emmy_NASDAQ_EA.mq5   |
//|                                  Copyright 2026, Trading Engine  |
//+------------------------------------------------------------------+
#property copyright "Emmy Trading Engine"
#property version   "3.07"
#property strict

#include <Trade\\Trade.mqh>

//--- Input Parameters
input group "=== Strategy Parameters ==="
input int      InpEmaFast           = 20;            // Fast EMA Period (M15)
input int      InpEmaSlow           = 50;            // Slow EMA Period (M15)
input int      InpEmaH1Period       = 200;           // Trend Filter EMA Period (H1)
input int      InpAtrPeriod         = 14;            // ATR Period
input int      InpAdxPeriod         = 14;            // ADX Period
input double   InpAdxThreshold      = 25.0;          // Minimum ADX Trend Filter

input group "=== Risk & Position Sizing ==="
input double   InpRiskPct           = 1.0;           // Risk % Per Trade
input double   InpAtrSlMult         = 2.5;           // Stop Loss ATR Multiplier
input int      InpTpPoints          = 0;             // Fixed Take Profit in Points (0 = Use ATR TP / Off)
input double   InpAtrTpMult         = 0.0;           // Take Profit ATR Multiplier (Used if InpTpPoints = 0)
input double   InpBreakevenAtrMult  = 1.0;           // Profit Target (ATR Mult) to Move SL to Breakeven
input int      InpTrailPoints       = 0;             // Fixed Trailing Stop in Points (0 = Use ATR Trail / Off)
input double   InpAtrTrailMult      = 1.2;           // Trailing Stop ATR Multiplier (Used if InpTrailPoints = 0)
input int      InpTrailStepPoints   = 10;            // Min SL Improvement in Points Before Modifying
input double   InpMaxDailyLossPct   = 3.0;           // Max Daily Loss Circuit Breaker (%)
input bool     InpCloseOnCircuit    = false;         // Close Open Positions When Daily Loss Limit Hits

input group "=== Spread & Session Filters ==="
input double   InpMaxForexSpreadPips   = 3.0;        // Max Allowed Forex Spread (Pips)
input double   InpMaxIndexSpreadPoints = 300.0;      // Max Allowed Index/USTEC Spread (Points)
input int      InpSessionStartHour  = 13;            // Session Start Hour (Server/UTC)
input int      InpSessionEndHour    = 20;            // Session End Hour (Server/UTC)
input bool     InpAvoidRollover     = true;          // Avoid Rollover (21:00-23:59)

input group "=== Economic Calendar News Filter ==="
input bool     InpUseNewsFilter     = true;          // Enable Built-in News Filter
input int      InpNewsBufferMinutes = 15;            // Minutes to Pause Before & After News

input group "=== Telegram Alerts ==="
input string   InpTelegramToken     = "";            // Telegram Bot Token
input string   InpTelegramChatID    = "";            // Telegram Chat ID

input group "=== System Setup ==="
input ulong    InpMagicNumber       = 1002050;       // Unique Magic Number

//--- Global Variables
CTrade         trade;
int            hEma20, hEma50, hEmaH1, hAtr, hAdx;
datetime       lastBarTime;
double         startingEquity;
int            currentEquityDay;
bool           circuitAlertSent;
int            lastSummaryDay;
datetime       lastNewsAlertTime;
datetime       lastNewsLogTime;

//+------------------------------------------------------------------+
//| Telegram Notification Engine (Skipped in Strategy Tester)        |
//+------------------------------------------------------------------+
string UrlEncode(string text)
  {
   StringReplace(text, "%", "%25");
   StringReplace(text, " ", "%20");
   StringReplace(text, "\\n", "%0A");
   StringReplace(text, "#", "%23");
   StringReplace(text, "&", "%26");
   StringReplace(text, "=", "%3D");
   StringReplace(text, "+", "%2B");
   return text;
  }

void SendTelegramAlert(string message)
  {
   if(MQLInfoInteger(MQL_TESTER) || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   if(InpTelegramToken == "" || InpTelegramChatID == "" || InpTelegramToken == "YOUR_BOT_TOKEN_HERE") return;

   string url = "https://api.telegram.org/bot" + InpTelegramToken + "/sendMessage";
   string headers = "Content-Type: application/x-www-form-urlencoded\\r\\n";
   string postData = "chat_id=" + InpTelegramChatID + "&text=" + UrlEncode(message) + "&parse_mode=HTML";

   char data[];
   char result[];
   string resultHeaders;

   StringToCharArray(postData, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(ArraySize(data) > 0)
      ArrayResize(data, ArraySize(data) - 1);

   int res = WebRequest("POST", url, headers, 3000, data, result, resultHeaders);
   if(res != 200)
     {
      PrintFormat("Telegram WebRequest returned status code %d (Error %d)", res, GetLastError());
     }
  }

//+------------------------------------------------------------------+
//| Position Helpers                                                 |
//+------------------------------------------------------------------+
bool HasOpenPosition(ENUM_POSITION_TYPE posType)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0 &&
         PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber &&
         (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == posType)
        {
         return true;
        }
     }
   return false;
  }

void CloseExistingPositions(ENUM_POSITION_TYPE posTypeToClose)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0 &&
         PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
        {
         if((ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == posTypeToClose)
           {
            if(trade.PositionClose(ticket))
               SendTelegramAlert("Position Closed - " + _Symbol);
           }
        }
     }
  }

//+------------------------------------------------------------------+
//| Expert Initialization Function                                   |
//+------------------------------------------------------------------+
int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagicNumber);

   hEma20  = iMA(_Symbol, PERIOD_M15, InpEmaFast, 0, MODE_EMA, PRICE_CLOSE);
   hEma50  = iMA(_Symbol, PERIOD_M15, InpEmaSlow, 0, MODE_EMA, PRICE_CLOSE);
   hEmaH1  = iMA(_Symbol, PERIOD_H1, InpEmaH1Period, 0, MODE_EMA, PRICE_CLOSE);
   hAtr    = iATR(_Symbol, PERIOD_M15, InpAtrPeriod);
   hAdx    = iADX(_Symbol, PERIOD_M15, InpAdxPeriod);

   if(hEma20 == INVALID_HANDLE || hEma50 == INVALID_HANDLE || hEmaH1 == INVALID_HANDLE ||
      hAtr == INVALID_HANDLE || hAdx == INVALID_HANDLE)
     {
      Print("Error initializing indicator handles.");
      return(INIT_FAILED);
     }

   MqlDateTime dt;
   TimeCurrent(dt);

   startingEquity    = AccountInfoDouble(ACCOUNT_EQUITY);
   currentEquityDay  = dt.day;
   circuitAlertSent  = false;
   lastBarTime       = 0;
   lastSummaryDay    = -1;
   lastNewsAlertTime = 0;
   lastNewsLogTime   = 0;

   SendTelegramAlert("Emmy NASDAQ EA v3.07 Loaded - " + _Symbol);
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
//| Expert Deinitialization Function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   IndicatorRelease(hEma20);
   IndicatorRelease(hEma50);
   IndicatorRelease(hEmaH1);
   IndicatorRelease(hAtr);
   IndicatorRelease(hAdx);

   SendTelegramAlert("Emmy NASDAQ EA v3.07 Unloaded - " + _Symbol);
  }

//+------------------------------------------------------------------+
//| Position Sizing Engine (Floored so Risk % is never exceeded)     |
//+------------------------------------------------------------------+
double CalculateLotSize(double slDistancePrice)
  {
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   if(slDistancePrice <= 0.0) return minLot;

   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double riskAmount = equity * (InpRiskPct / 100.0);

   double tickValue  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickSize <= 0.0 || tickValue <= 0.0) return minLot;

   double ticksAtRisk = slDistancePrice / tickSize;
   double costPerLot  = ticksAtRisk * tickValue;
   if(costPerLot <= 0.0) return minLot;

   double rawLot = riskAmount / costPerLot;
   double step   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double maxLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(step <= 0.0) return minLot;

   double lot = MathFloor(rawLot / step) * step;
   lot = MathMax(minLot, MathMin(maxLot, lot));

   return NormalizeDouble(lot, 2);
  }

//+------------------------------------------------------------------+
//| Take Profit Calculation Helper                                   |
//+------------------------------------------------------------------+
double CalculateTakeProfit(ENUM_ORDER_TYPE orderType, double entryPrice, double currentAtr, int digits, double point)
  {
   double minStopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double tpDistance = 0.0;

   if(InpTpPoints > 0)
      tpDistance = InpTpPoints * point;
   else if(InpAtrTpMult > 0.0)
      tpDistance = currentAtr * InpAtrTpMult;
   else
      return 0.0;

   if(tpDistance < minStopsLevel)
      tpDistance = minStopsLevel + (2.0 * point);

   if(orderType == ORDER_TYPE_BUY)
      return NormalizeDouble(entryPrice + tpDistance, digits);
   else if(orderType == ORDER_TYPE_SELL)
      return NormalizeDouble(entryPrice - tpDistance, digits);

   return 0.0;
  }

//+------------------------------------------------------------------+
//| Spread Filter Engine                                             |
//+------------------------------------------------------------------+
bool IsSpreadAllowed(string symbol)
  {
   long spreadPoints = SymbolInfoInteger(symbol, SYMBOL_SPREAD);
   int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);

   bool isIndex = (StringFind(symbol, "US") != -1 || StringFind(symbol, "NAS") != -1 ||
                   StringFind(symbol, "100") != -1 || StringFind(symbol, "GER") != -1 ||
                   StringFind(symbol, "USTEC") != -1);

   if(isIndex)
     {
      if(spreadPoints > InpMaxIndexSpreadPoints)
        {
         PrintFormat("[SPREAD EXCEEDED] %s: Current spread %d points > Max %d points", symbol, spreadPoints, (int)InpMaxIndexSpreadPoints);
         return false;
        }
     }
   else
     {
      double pipMultiplier = (digits == 3 || digits == 5) ? 10.0 : 1.0;
      double spreadPips = (pipMultiplier > 0.0) ? (spreadPoints / pipMultiplier) : (double)spreadPoints;

      if(spreadPips > InpMaxForexSpreadPips)
        {
         PrintFormat("[SPREAD EXCEEDED] %s: Current spread %.1f pips > Max %.1f pips", symbol, spreadPips, InpMaxForexSpreadPips);
         return false;
        }
     }

   return true;
  }

//+------------------------------------------------------------------+
//| Economic Calendar Filter Engine                                  |
//+------------------------------------------------------------------+
bool CheckCalendarForCurrency(string currency, datetime fromTime, datetime toTime, string symbol)
  {
   MqlCalendarValue values[];

   int count = CalendarValueHistory(values, fromTime, toTime, NULL, currency);

   if(count > 0)
     {
      for(int i = 0; i < count; i++)
        {
         if(values[i].time < fromTime || values[i].time > toTime) continue;

         MqlCalendarEvent event;
         if(CalendarEventById(values[i].event_id, event))
           {
            if(event.importance == CALENDAR_IMPORTANCE_HIGH)
              {
               datetime nowServer = TimeCurrent();
               if(nowServer - lastNewsLogTime >= 300)
                 {
                  PrintFormat("[NEWS FILTER BLOCKED] %s: High-impact event '%s' (%s) scheduled near %s",
                              symbol, event.name, currency, TimeToString(values[i].time, TIME_DATE|TIME_MINUTES));
                  lastNewsLogTime = nowServer;
                 }

               if(nowServer - lastNewsAlertTime >= 1800)
                 {
                  string msg = "<b>EMMY NEWS FILTER TRIGGERED</b>\\n";
                  msg += "<b>Symbol:</b> " + symbol + "\\n";
                  msg += "<b>Currency:</b> " + currency + "\\n";
                  msg += "<b>Event:</b> " + event.name + "\\n";
                  msg += "<b>Scheduled Time:</b> " + TimeToString(values[i].time, TIME_MINUTES);

                  SendTelegramAlert(msg);
                  lastNewsAlertTime = nowServer;
                 }

               return true;
              }
           }
        }
     }
   return false;
  }

bool IsHighImpactNewsNear(string symbol)
  {
   if(!InpUseNewsFilter) return false;

   datetime nowServer = TimeCurrent();
   int bufferSec = MathMax(0, InpNewsBufferMinutes) * 60;
   datetime fromTime = nowServer - bufferSec;
   datetime toTime   = nowServer + bufferSec;

   string baseCurrency  = SymbolInfoString(symbol, SYMBOL_CURRENCY_BASE);
   string quoteCurrency = SymbolInfoString(symbol, SYMBOL_CURRENCY_PROFIT);

   if(baseCurrency == "" || StringLen(baseCurrency) < 3) baseCurrency = "USD";
   if(quoteCurrency == "" || StringLen(quoteCurrency) < 3) quoteCurrency = "USD";

   if(CheckCalendarForCurrency(baseCurrency, fromTime, toTime, symbol))
      return true;

   if(baseCurrency != quoteCurrency)
     {
      if(CheckCalendarForCurrency(quoteCurrency, fromTime, toTime, symbol))
         return true;
     }

   return false;
  }

//+------------------------------------------------------------------+
//| Session & Daily Circuit Breaker Checks                           |
//+------------------------------------------------------------------+
bool IsValidSession(const MqlDateTime &dt)
  {
   if(InpAvoidRollover && dt.hour >= 21 && dt.hour <= 23) return false;
   return (dt.hour >= InpSessionStartHour && dt.hour <= InpSessionEndHour);
  }

bool CheckCircuitBreaker(const MqlDateTime &dt)
  {
   if(dt.day != currentEquityDay || startingEquity <= 0.0)
     {
      currentEquityDay = dt.day;
      startingEquity   = AccountInfoDouble(ACCOUNT_EQUITY);
      circuitAlertSent = false;
      if(startingEquity <= 0.0) return false;
     }

   double currentEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   double drawdown = ((startingEquity - currentEquity) / startingEquity) * 100.0;

   if(drawdown >= InpMaxDailyLossPct)
     {
      if(InpCloseOnCircuit)
        {
         CloseExistingPositions(POSITION_TYPE_BUY);
         CloseExistingPositions(POSITION_TYPE_SELL);
        }

      if(!circuitAlertSent)
        {
         SendTelegramAlert("CIRCUIT BREAKER TRIGGERED (" + _Symbol + ") - Daily drawdown: " +
                           DoubleToString(drawdown, 2) + "%");
         circuitAlertSent = true;
        }
      return true;
     }
   return false;
  }

//+------------------------------------------------------------------+
//| Breakeven & Profit-Locking Trailing Stop Management              |
//+------------------------------------------------------------------+
void ApplyBreakevenAndTrailing(double currentAtr)
  {
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   int digits   = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double minStopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double stepBuffer    = MathMax(0, InpTrailStepPoints) * point;
   double beTriggerDist = currentAtr * InpBreakevenAtrMult;
   double beLockBuffer  = 2.0 * point;

   double trailDist = 0.0;
   if(InpTrailPoints > 0)
      trailDist = InpTrailPoints * point;
   else if(InpAtrTrailMult > 0.0)
      trailDist = currentAtr * InpAtrTrailMult;

   if(trailDist > 0.0 && trailDist < minStopsLevel)
      trailDist = minStopsLevel;

   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket > 0 &&
         PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == (long)InpMagicNumber)
        {
         ENUM_POSITION_TYPE type = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
         double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
         double currentSl = PositionGetDouble(POSITION_SL);
         double currentTp = PositionGetDouble(POSITION_TP);

         if(type == POSITION_TYPE_BUY)
           {
            double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
            double profitDistance = bid - openPrice;

            if(profitDistance >= beTriggerDist && currentSl < openPrice)
              {
               double beSl = NormalizeDouble(openPrice + beLockBuffer, digits);
               if((bid - beSl) >= minStopsLevel && beSl > currentSl)
                 {
                  if(trade.PositionModify(ticket, beSl, currentTp))
                     SendTelegramAlert("Breakeven Triggered (BUY) - " + _Symbol);
                  continue;
                 }
              }

            if(trailDist > 0.0 && currentSl >= openPrice)
              {
               double candSl = NormalizeDouble(bid - trailDist, digits);
               if((bid - candSl) < minStopsLevel) candSl = NormalizeDouble(bid - minStopsLevel, digits);

               if(candSl > openPrice && (candSl - currentSl) >= stepBuffer)
                 {
                  trade.PositionModify(ticket, candSl, currentTp);
                 }
              }
           }
         else if(type == POSITION_TYPE_SELL)
           {
            double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
            double profitDistance = openPrice - ask;

            if(profitDistance >= beTriggerDist && (currentSl == 0.0 || currentSl > openPrice))
              {
               double beSl = NormalizeDouble(openPrice - beLockBuffer, digits);
               if((beSl - ask) >= minStopsLevel && (currentSl == 0.0 || beSl < currentSl))
                 {
                  if(trade.PositionModify(ticket, beSl, currentTp))
                     SendTelegramAlert("Breakeven Triggered (SELL) - " + _Symbol);
                  continue;
                 }
              }

            if(trailDist > 0.0 && currentSl > 0.0 && currentSl <= openPrice)
              {
               double candSl = NormalizeDouble(ask + trailDist, digits);
               if((candSl - ask) < minStopsLevel) candSl = NormalizeDouble(ask + minStopsLevel, digits);

               if(candSl < openPrice && (currentSl - candSl) >= stepBuffer)
                 {
                  trade.PositionModify(ticket, candSl, currentTp);
                 }
              }
           }
        }
     }
  }

//+------------------------------------------------------------------+
//| OnTick Execution Loop                                            |
//+------------------------------------------------------------------+
void OnTick()
  {
   MqlDateTime dt;
   if(!TimeToStruct(TimeCurrent(), dt)) return;

   if(CheckCircuitBreaker(dt)) return;

   if(dt.hour == 20 && dt.day != lastSummaryDay)
     {
      double equity  = AccountInfoDouble(ACCOUNT_EQUITY);
      double balance = AccountInfoDouble(ACCOUNT_BALANCE);
      double diff    = equity - startingEquity;
      double pct     = (startingEquity > 0.0) ? ((diff / startingEquity) * 100.0) : 0.0;

      SendTelegramAlert("DAILY SUMMARY (" + _Symbol + ") - Balance: $" + DoubleToString(balance, 2) +
                        " | Equity: $" + DoubleToString(equity, 2) +
                        " | P/L: $" + DoubleToString(diff, 2) + " (" + DoubleToString(pct, 2) + "%)");
      lastSummaryDay = dt.day;
     }

   double atrBuf[];
   ArraySetAsSeries(atrBuf, true);
   if(CopyBuffer(hAtr, 0, 0, 2, atrBuf) < 2) return;
   double currentAtr = atrBuf[0];

   ApplyBreakevenAndTrailing(currentAtr);

   datetime currentBarTime = iTime(_Symbol, PERIOD_M15, 0);
   if(currentBarTime == 0 || currentBarTime == lastBarTime) return;

   if(BarsCalculated(hEma20) < 3 || BarsCalculated(hEma50) < 3 ||
      BarsCalculated(hAdx) < 3 || BarsCalculated(hEmaH1) < 1) return;

   // Mark bar processed immediately so non-signal ticks do not hammer CalendarValueHistory
   lastBarTime = currentBarTime;

   if(!IsValidSession(dt)) return;
   if(!IsSpreadAllowed(_Symbol)) return;
   if(IsHighImpactNewsNear(_Symbol)) return;

   double ema20Buf[], ema50Buf[], adxBuf[], emaH1Buf[];
   ArraySetAsSeries(ema20Buf, true);
   ArraySetAsSeries(ema50Buf, true);
   ArraySetAsSeries(adxBuf, true);
   ArraySetAsSeries(emaH1Buf, true);

   if(CopyBuffer(hEma20, 0, 0, 3, ema20Buf) < 3) return;
   if(CopyBuffer(hEma50, 0, 0, 3, ema50Buf) < 3) return;
   if(CopyBuffer(hAdx, 0, 0, 3, adxBuf) < 3) return;
   if(CopyBuffer(hEmaH1, 0, 0, 1, emaH1Buf) < 1) return;

   bool emaBullCross = (ema20Buf[2] <= ema50Buf[2]) && (ema20Buf[1] > ema50Buf[1]);
   bool emaBearCross = (ema20Buf[2] >= ema50Buf[2]) && (ema20Buf[1] < ema50Buf[1]);
   bool hasTrend     = adxBuf[1] >= InpAdxThreshold;

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);

   bool h1Uptrend   = (ask > emaH1Buf[0]);
   bool h1Downtrend = (bid < emaH1Buf[0]);

   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   double minStopsLevel = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double slDistance = MathMax(currentAtr * InpAtrSlMult, minStopsLevel + (2.0 * point));
   double lotSize = CalculateLotSize(slDistance);

   if(emaBullCross && hasTrend && h1Uptrend)
     {
      CloseExistingPositions(POSITION_TYPE_SELL);
      if(HasOpenPosition(POSITION_TYPE_BUY)) return;

      double sl = NormalizeDouble(ask - slDistance, digits);
      double tp = CalculateTakeProfit(ORDER_TYPE_BUY, ask, currentAtr, digits, point);

      if(trade.Buy(lotSize, _Symbol, ask, sl, tp, "Emmy v3.07 Entry"))
        {
         SendTelegramAlert("LIVE BUY SIGNAL - " + _Symbol + " @ " + DoubleToString(ask, digits) +
                           " | Lots: " + DoubleToString(lotSize, 2));
        }
      else
        {
         PrintFormat("BUY failed: %d - %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
        }
     }
   else if(emaBearCross && hasTrend && h1Downtrend)
     {
      CloseExistingPositions(POSITION_TYPE_BUY);
      if(HasOpenPosition(POSITION_TYPE_SELL)) return;

      double sl = NormalizeDouble(bid + slDistance, digits);
      double tp = CalculateTakeProfit(ORDER_TYPE_SELL, bid, currentAtr, digits, point);

      if(trade.Sell(lotSize, _Symbol, bid, sl, tp, "Emmy v3.07 Entry"))
        {
         SendTelegramAlert("LIVE SELL SIGNAL - " + _Symbol + " @ " + DoubleToString(bid, digits) +
                           " | Lots: " + DoubleToString(lotSize, 2));
        }
      else
        {
         PrintFormat("SELL failed: %d - %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
        }
     }
  }
//+------------------------------------------------------------------+`;

export const TRADING_BOTS_PRESET: TradingBotPreset[] = [
  {
    name: 'Emmy EMA Crossover',
    fileName: 'Emmy_EMA_Crossover.mq5',
    version: '2.12',
    platform: 'MetaTrader 5 (MQL5)',
    magicNumber: '987654',
    strategySummary:
      '20/50 EMA crossover on closed bars filtered by H1 HTF EMA trend and ADX >= 20. Uses ATR-scaled SL/TP, auto-breakeven (1.0x ATR + spread buffer), ATR trailing stop (1.5x ATR), reverse-crossover exit before filters, and per-tick pending entry retries when spread spikes.',
    timeframes: 'Chart TF (M15 default) + H1 HTF Filter',
    riskSummary:
      '1.0% Equity risk per trade · 2.0x ATR SL (capped 200 pts) · 3.0x ATR TP · 1.5x min-lot risk overrun guard · Max spread 30 pts',
    auditFindings:
      '1. Cleanest architecture of the 4 bots: closed-bar signal logic, MQL_TESTER guard on Telegram, min-lot overrun protection, and spread-safe breakeven.\n2. Optional improvement: add a daily loss circuit breaker if running alongside Emmy Scalper/NASDAQ on the same account.\n3. Check InpMaxSpread (30 pts) on 5-digit brokers or gold/indices so valid breakouts are not skipped.',
    sourceCode: EMMY_EMA_CROSSOVER_CODE,
    status: 'Active',
  },
  {
    name: 'Emmy Richie EA',
    fileName: 'Emmy_Richie_EA.mq5',
    version: '1.02',
    platform: 'MetaTrader 5 (MQL5)',
    magicNumber: '1004',
    strategySummary:
      'The Richie Strategy: Liquidity Sweep (10–200 pts beyond 15-bar swing high/low that closes back inside) + J-Hook structure break aligned with the 200 EMA macro trend. Supports % equity or fixed lot sizing and optional Beast Mode time window (11:00–13:00).',
    timeframes: 'Chart TF (200 EMA macro trend + 15-bar swing lookback)',
    riskSummary:
      '2.0% Equity risk (or 0.10 fixed) · 1:2.5 Risk-to-Reward · $20 Daily Loss Circuit Breaker · Single position per symbol/magic',
    auditFindings:
      '1. J-Hook timing: OnTick exits early after bar-open, so `rates[0].close > swingHigh || ask > swingHigh` only evaluates once at bar open instead of intra-bar or on confirmed bar close.\n2. Telegram in Tester: SendTelegramAlert lacks MQL_TESTER / MQL_OPTIMIZATION skip and uses a 10,000 ms timeout.\n3. Missing guards: No InpMaxSpread filter and no min-lot risk overrun cap; daily circuit breaker halts new trades without closing open trades.',
    sourceCode: EMMY_RICHIE_EA_CODE,
    status: 'Needs Fix',
  },
  {
    name: 'Emmy Scalper',
    fileName: 'Emmy Scalper.mq5',
    version: '1.03',
    platform: 'MetaTrader 5 (MQL5)',
    magicNumber: '777101',
    strategySummary:
      'Fast 9/21 EMA crossover filtered by 200 EMA macro trend on closed bars, with ATR 1.5x SL and 2.0x Risk-to-Reward TP inside a 08:00–17:00 server session window.',
    timeframes: 'Chart TF (Scalping M5/M15)',
    riskSummary:
      '1.0% Equity risk (or 0.10 fixed) · Max spread 30 pts (0 = Off) · Single position guard · Daily circuit breakers: +$100 profit / -$50 loss',
    auditFindings:
      'Updated to v1.03: Added HasOpenPosition() duplicate-trade guard, full SendTelegramAlert() with MQL_TESTER skip, SYMBOL_TRADE_STOPS_LEVEL minimum stop enforcement, daily circuit-breaker Telegram alert once per day, and new-bar caching before CopyBuffer.',
    sourceCode: EMMY_SCALPER_CODE,
    status: 'Testing',
  },
  {
    name: 'Emmy NASDAQ EA',
    fileName: 'Emmy_NASDAQ_EA.mq5',
    version: '3.07',
    platform: 'MetaTrader 5 (MQL5)',
    magicNumber: '1002050',
    strategySummary:
      'NASDAQ/Index & Forex trend EA using hardcoded M15 20/50 EMA crossover, H1 200 EMA trend filter, ADX >= 25, ATR 2.5x SL, auto-breakeven (1.0x ATR), ATR trailing stop (1.2x ATR), built-in MQL5 Economic Calendar news filter (±15 min), and 20:00 daily Telegram summary.',
    timeframes: 'Hardcoded M15 Entry + H1 200 EMA Filter',
    riskSummary:
      '1.0% Equity risk (floored) · 2.5x ATR SL · 3.0% Max Daily Drawdown Circuit Breaker (resets daily) · Max Index Spread 300 pts / Forex 3.0 pips · Session 13:00–20:00',
    auditFindings:
      'Updated to v3.07: Fixed daily startingEquity & circuitAlertSent reset on new calendar days, moved lastBarTime update before session/news filters so ticks do not spam CalendarValueHistory, added HasOpenPosition() + MQL_TESTER Telegram guard, floored lot sizing, and verified breakeven PositionModify before alerting.',
    sourceCode: EMMY_NASDAQ_EA_CODE,
    status: 'Testing',
  },
];
