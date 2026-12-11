import type { AdjudicationRequest, JoinedSession, PublicSessionState, RoundChains, RoundStandings, SessionAnalyticsResponse, SurveySubmissionReceipt } from "../../api/sessions-api.ts";
import type { ChainSubmission } from "../../domain/chain-path.ts";
import type { SurveySubmission } from "../../domain/feedback-survey.ts";
import type { RoundTimers } from "../../domain/game-setup.ts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { ApiHttpError } from "../../api/http-client.ts";
import { clearSeat } from "../../api/session-seat-store.ts";
import { adjudicateChain, advancePhase, createSession, createSoloSession, endSession, extendPhase, getRoundStandings, getSessionAnalytics, getSessionState, joinSession, leaveSession, listRoundChains, submitChain, submitSurvey } from "../../api/sessions-api.ts";
import { isSeatRefused } from "../../domain/chain-path.ts";
import { isSurveyAlreadySubmitted } from "../../domain/feedback-survey.ts";
import { classroomGameRequest } from "../../domain/game-setup.ts";
import { phaseActionRefusal } from "../../domain/phase-actions.ts";
import { soloPracticeRequest } from "../../domain/solo-practice.ts";
import { useSessionSeat } from "./use-session-seat.ts";

// The only game-session file that uses TanStack Query. Screens call these hooks by what they do;
// each returns TanStack's result object (`data`, `error`, `isPending`, `mutate`, ...).

// How often the Session Shell asks for the state: the class moves together within 2 seconds.
export const SESSION_POLL_MS = 2000;

// The cache name of a session's state. The seat's token is in it so a new seat for the session is asked
// about afresh.
function sessionStateKey(sessionId: string, token: string | undefined) {
  return [
    "sessions",
    sessionId,
    "state",
    token,
  ] as const;
}

export interface JoinRequest {
  roomCode: string;
  displayName: string;
}

export interface JoinCallbacks {
  onSuccess: (joined: JoinedSession) => void;
}

// Join a Game Session by room code: POST /api/v1/sessions/join. Saves the learner's seat on success.
export function useJoinSession({ onSuccess }: JoinCallbacks) {
  return useMutation<JoinedSession, ApiHttpError, JoinRequest>({
    // The call `mutate({ roomCode, displayName })` makes.
    mutationFn: ({ roomCode, displayName }) => joinSession(roomCode, displayName),
    // Runs once the API accepts the join and the seat is stored.
    onSuccess,
  });
}

// The Game Session state, polled every 2 seconds while the Session Shell shows (no useEffect, no SSE).
export function useSessionState(sessionId: string) {
  const seat = useSessionSeat(sessionId);
  return useQuery<PublicSessionState, ApiHttpError>({
    // The cache name, per session and seat.
    queryKey: sessionStateKey(sessionId, seat?.token),
    // The call that fetches the state with the seat's Capability Token.
    queryFn: () => getSessionState(sessionId),
    // Ask only while this tab holds a seat for the session.
    enabled: seat !== null,
    refetchInterval: SESSION_POLL_MS,
  });
}

export interface ClassroomGameChoices {
  packId: string;
  timers: RoundTimers;
  includeSurvey: boolean;
}

export interface CreateGameCallbacks {
  onSuccess: (created: JoinedSession) => void;
}

// Start a Classroom Game from Game Setup: POST /api/v1/sessions with the Account Token. On success the
// instructor seat is stored and the reply's state is cached, so the Session Shell opens without a loading
// flash or a state request first.
export function useCreateClassroomGame({ onSuccess }: CreateGameCallbacks) {
  const queryClient = useQueryClient();
  return useMutation<JoinedSession, ApiHttpError, ClassroomGameChoices>({
    // The call `mutate({ packId, timers, includeSurvey })` makes, with the fixed Classroom Game body.
    mutationFn: ({ packId, timers, includeSurvey }) => createSession(classroomGameRequest(packId, timers, includeSurvey)),
    // Runs once the game exists and the seat is stored: cache its state, then hand over to the screen.
    onSuccess: (created) => {
      queryClient.setQueryData(sessionStateKey(created.seat.sessionId, created.seat.token), created.state);
      onSuccess(created);
    },
  });
}

// Creates the Solo Practice game, then moves it from Pre-test into the trial round (one advance with the
// instructor token), so the player lands where How to play is. A failed advance keeps the game in Pre-test,
// whose solo start screen offers the same advance: the game itself was created.
async function startSoloPractice(displayName: string): Promise<JoinedSession> {
  const created = await createSoloSession(soloPracticeRequest(displayName));
  try {
    return { ...created, state: await advancePhase(created.seat.sessionId) };
  }
  catch {
    return created;
  }
}

// Start Solo Practice from /login: POST /api/v1/sessions with no Account Token, then one advance. On success
// the solo seat is stored and the game's state is cached, so the Session Shell opens without a loading flash.
export function useStartSoloPractice({ onSuccess }: CreateGameCallbacks) {
  const queryClient = useQueryClient();
  return useMutation<JoinedSession, ApiHttpError, string>({
    // The call `mutate(displayName)` makes; a blank name is left out.
    mutationFn: startSoloPractice,
    // Runs once the game exists and the seat is stored: cache its state, then hand over to the screen.
    onSuccess: (started) => {
      queryClient.setQueryData(sessionStateKey(started.seat.sessionId, started.seat.token), started.state);
      onSuccess(started);
    },
  });
}

// An instructor phase action (advance, +1 min, end) that answers with the new state. The reply's state
// goes straight into the cache, so this screen updates without waiting for the poll (learners follow on
// theirs). A "moved on" 409 asks for the state again; a 403 forgets the seat the server no longer
// accepts, so the Session Shell shows its no-seat screen. `call` may `show` a state it passes through on
// the way (advancing into the feedback survey shows Post-test first).
function usePhaseAction(
  sessionId: string,
  call: (sessionId: string, show: (state: PublicSessionState) => void) => Promise<PublicSessionState>,
) {
  const queryClient = useQueryClient();
  const seat = useSessionSeat(sessionId);
  const key = sessionStateKey(sessionId, seat?.token);
  return useMutation<PublicSessionState, ApiHttpError, void>({
    // The call `mutate()` makes.
    mutationFn: () => call(sessionId, state => queryClient.setQueryData(key, state)),
    // Runs once the server has changed the game: show it at once.
    onSuccess: (state) => {
      queryClient.setQueryData(key, state);
    },
    // Runs when the server refuses: catch up with the game, or give up the refused seat.
    onError: (error) => {
      const refusal = phaseActionRefusal(error);
      if (refusal === "moved-on")
        void queryClient.invalidateQueries({ queryKey: key });
      else if (refusal === "no-seat")
        clearSeat(sessionId);
    },
  });
}

// Move the class to the next phase: POST /phase { action: "advance" }.
export function useAdvancePhase(sessionId: string) {
  return usePhaseAction(sessionId, advancePhase);
}

// From Round 2's results into the feedback survey (react-survey spec): two advances in sequence, through
// Post-test, so the class never sees a Post-test screen. Post-test's state is shown as soon as it arrives, so
// if the second advance fails the game sits in Post-test, whose Next starts the survey. The second advance
// is sent only if the first really landed in Post-test (someone else may have moved the game).
async function advanceIntoSurvey(sessionId: string, show: (state: PublicSessionState) => void) {
  const posttest = await advancePhase(sessionId);
  if (posttest.currentPhase !== "posttest")
    return posttest;
  show(posttest);
  return advancePhase(sessionId);
}

export function useAdvanceIntoSurvey(sessionId: string) {
  return usePhaseAction(sessionId, advanceIntoSurvey);
}

// Give the current timed phase one more minute: POST /phase/extend { seconds: 60 }.
export function useExtendPhase(sessionId: string) {
  return usePhaseAction(sessionId, extendPhase);
}

// End the game for everyone: POST /end, no body.
export function useEndGame(sessionId: string) {
  return usePhaseAction(sessionId, endSession);
}

// The learner leaves the game: POST /leave, no body, with the participant's Capability Token. After the
// reply this tab forgets the seat (and its cached state) and goes to the join screen, /login, so the next
// person at this computer starts clean. A refusal keeps the seat: the learner stays in the game and the
// screen says leaving did not work.
export function useLeaveGame(sessionId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation<PublicSessionState, ApiHttpError, void>({
    // The call `mutate()` makes.
    mutationFn: () => leaveSession(sessionId),
    // Runs once the server has marked the learner as left.
    onSuccess: () => {
      void navigate("/login");
      clearSeat(sessionId);
      queryClient.removeQueries({
        queryKey: ["sessions", sessionId],
      });
    },
  });
}

// The cache name of a round's chain list, per seat (a learner and the teacher see different lists).
function roundChainsKey(sessionId: string, roundNumber: number, token: string | undefined) {
  return [
    "sessions",
    sessionId,
    "rounds",
    roundNumber,
    "chains",
    token,
  ] as const;
}

// The round's submitted chains: GET /rounds/{n}/chains, polled every 2 seconds while a chain-mapping view
// shows (the hook lives in that view). A learner gets their own chains, the teacher every chain.
export function useRoundChains(sessionId: string, roundNumber: number) {
  const seat = useSessionSeat(sessionId);
  return useQuery<RoundChains, ApiHttpError>({
    // The cache name, per session, round and seat.
    queryKey: roundChainsKey(sessionId, roundNumber, seat?.token),
    // The call that fetches the list with the seat's Capability Token.
    queryFn: () => listRoundChains(sessionId, roundNumber),
    enabled: seat !== null,
    refetchInterval: SESSION_POLL_MS,
  });
}

// Submit a Concept Chain to the active round: POST /rounds/{n}/chains with the participant seat. On the
// 201 the round's chain list is asked for again, so the new chain shows without waiting for the poll. A 403
// FORBIDDEN_ROLE forgets the seat the server no longer accepts, so the Session Shell shows its no-seat screen;
// every other refusal keeps the seat (the view explains it).
export function useSubmitChain(sessionId: string, roundNumber: number) {
  const queryClient = useQueryClient();
  const seat = useSessionSeat(sessionId);
  return useMutation<unknown, ApiHttpError, ChainSubmission>({
    // The call `mutate(submission)` makes.
    mutationFn: submission => submitChain(sessionId, roundNumber, submission),
    // Runs once the server has recorded the chain.
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: roundChainsKey(sessionId, roundNumber, seat?.token),
      });
    },
    // Runs when the server refuses the chain or cannot be reached.
    onError: (error) => {
      if (isSeatRefused(error))
        clearSeat(sessionId);
    },
  });
}

export interface AdjudicateVariables {
  chainId: string;
  request: AdjudicationRequest;
}

// A peer vote or an Instructor Final Ruling on one chain: POST /rounds/{n}/chains/{chainId}/adjudicate with
// this tab's seat. The reply has no display names, so on the 200 the round's chain list is asked for again,
// and the mutation stays pending until that list is in: the screen shows the new vote and its confirmation
// together. A 403 FORBIDDEN_ROLE forgets the seat, so the Session Shell shows its no-seat screen.
export function useAdjudicateChain(sessionId: string, roundNumber: number) {
  const queryClient = useQueryClient();
  const seat = useSessionSeat(sessionId);
  return useMutation<unknown, ApiHttpError, AdjudicateVariables>({
    // The call `mutate({ chainId, request })` makes.
    mutationFn: ({ chainId, request }) => adjudicateChain(sessionId, roundNumber, chainId, request),
    // Runs once the server has recorded it; returning the refetch keeps the mutation pending until it ends.
    onSuccess: () => queryClient.invalidateQueries({
      queryKey: roundChainsKey(sessionId, roundNumber, seat?.token),
    }),
    // Runs when the server refuses or cannot be reached. A refusal often means the list is stale (the
    // teacher ruled, the chain is gone), so it is refetched; a refused seat shows the no-seat screen.
    onError: (error) => {
      if (isSeatRefused(error)) {
        clearSeat(sessionId);
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: roundChainsKey(sessionId, roundNumber, seat?.token),
      });
    },
  });
}

// How often Results asks for the analytics: its numbers change rarely (a late ruling, a learner leaving).
export const RESULTS_POLL_MS = 5000;

// The cache name of a session's analytics, per seat (a learner gets their own report, the teacher none).
function sessionAnalyticsKey(sessionId: string, token: string | undefined) {
  return [
    "sessions",
    sessionId,
    "analytics",
    token,
  ] as const;
}

// Results: GET /analytics with this tab's seat, polled every 5 seconds while Results shows (the hook lives
// in the Results view). A failed poll keeps the last report and the next poll tries again. A 403
// FORBIDDEN_ROLE forgets the seat the server no longer accepts, so the Session Shell shows its no-seat
// screen.
export function useSessionAnalytics(sessionId: string) {
  const seat = useSessionSeat(sessionId);
  return useQuery<SessionAnalyticsResponse, ApiHttpError>({
    // The cache name, per session and seat.
    queryKey: sessionAnalyticsKey(sessionId, seat?.token),
    // The call that fetches the analytics with the seat's Capability Token.
    queryFn: async () => {
      try {
        return await getSessionAnalytics(sessionId);
      }
      catch (error) {
        if (error instanceof ApiHttpError && isSeatRefused(error))
          clearSeat(sessionId);
        throw error;
      }
    },
    enabled: seat !== null,
    refetchInterval: RESULTS_POLL_MS,
  });
}

// The cache name of a round's standings, per seat.
function roundStandingsKey(sessionId: string, roundNumber: number, token: string | undefined) {
  return [
    "sessions",
    sessionId,
    "rounds",
    roundNumber,
    "standings",
    token,
  ] as const;
}

// A round's standings: GET /rounds/{n}/standings with this tab's seat, polled every 2 seconds while the
// round summary shows (the hook lives in that view), so a late ruling still shows up. A failed poll keeps
// the last standings and the next poll tries again. A 403 FORBIDDEN_ROLE forgets the seat the server no
// longer accepts, so the Session Shell shows its no-seat screen.
export function useRoundStandings(sessionId: string, roundNumber: number) {
  const seat = useSessionSeat(sessionId);
  return useQuery<RoundStandings, ApiHttpError>({
    // The cache name, per session, round and seat.
    queryKey: roundStandingsKey(sessionId, roundNumber, seat?.token),
    // The call that fetches the standings with the seat's Capability Token.
    queryFn: async () => {
      try {
        return await getRoundStandings(sessionId, roundNumber);
      }
      catch (error) {
        if (error instanceof ApiHttpError && isSeatRefused(error))
          clearSeat(sessionId);
        throw error;
      }
    },
    enabled: seat !== null,
    refetchInterval: SESSION_POLL_MS,
  });
}

// Submit the learner's perception survey: POST /survey with the participant seat. On the 201 (or a 409
// SURVEY_ALREADY_SUBMITTED, which means the answers are already in) the session state is asked for again,
// so `surveySubmitted` catches up without waiting for the poll. A 403 FORBIDDEN_ROLE forgets the seat the
// server no longer accepts, so the Session Shell shows its no-seat screen; every other refusal keeps the
// seat (the view explains it).
export function useSubmitSurvey(sessionId: string) {
  const queryClient = useQueryClient();
  const seat = useSessionSeat(sessionId);
  const key = sessionStateKey(sessionId, seat?.token);
  return useMutation<SurveySubmissionReceipt, ApiHttpError, SurveySubmission>({
    // The call `mutate(submission)` makes.
    mutationFn: submission => submitSurvey(sessionId, submission),
    // Runs once the server has recorded the survey.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
    // Runs when the server refuses the survey or cannot be reached.
    onError: (error) => {
      if (isSeatRefused(error)) {
        clearSeat(sessionId);
        return;
      }
      if (isSurveyAlreadySubmitted(error))
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
