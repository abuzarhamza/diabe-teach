@integration @game-session @solo
Feature: Solo Game Session Journey
  As an individual learner
  I want to practice concept chaining on my own
  So that I can improve my clinical reasoning skills independently

  Background:
    Given the curriculum pack "diabe-teach" is available

  @smoke @session-creation
  Scenario: Solo session auto-joins the creator as participant
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    Then the response status should be 201
    And the response should contain sessionId
    And the response should contain instructorToken
    And the solo participant should be auto-joined

  @phase-transition
  Scenario: Solo session progresses through phases
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And the instructor advances the phase
    Then the session phase should be "trial-orientation"
    When the instructor advances the phase
    Then the session phase should be "round-1:chain-mapping"
    And the active round number should be 1

  @chain-submission
  Scenario: Solo participant submits chains in round 1
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And the instructor advances the phase 2 times
    And participant "Alice" submits a concept chain for round 1
    Then the response status should be 201
    And the response should contain a chain with status "pending-review"
    And the chain length should be 4

  @phase-transition @chain-submission
  Scenario: Solo session completes round 1 chain-mapping
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And the instructor advances the phase 2 times
    Then the session phase should be "round-1:chain-mapping"
    When participant "Alice" submits a concept chain for round 1
    Then the response status should be 201
    When the instructor advances the phase
    Then the session phase should be "round-1:peer-adjudication"

  @phase-transition @round-progression
  Scenario: Solo session progresses to round 2
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And the instructor advances the phase 2 times
    Then the session phase should be "round-1:chain-mapping"
    When the instructor advances the phase
    Then the session phase should be "round-1:peer-adjudication"
    When the instructor advances the phase
    Then the session phase should be "round-1:round-summary"
    When the instructor advances the phase
    Then the session phase should be "round-2:chain-mapping"
    And the active round number should be 2

  @e2e @full-journey
  Scenario: Solo session completes full journey
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    # Phase: pretest -> trial-orientation
    And the instructor advances the phase
    # Phase: trial-orientation -> round-1:chain-mapping
    And the instructor advances the phase
    # Phase: round-1:chain-mapping -> round-1:peer-adjudication
    And the instructor advances the phase
    # Phase: round-1:peer-adjudication -> round-1:round-summary
    And the instructor advances the phase
    # Phase: round-1:round-summary -> round-2:chain-mapping
    And the instructor advances the phase
    # Phase: round-2:chain-mapping -> round-2:peer-adjudication
    And the instructor advances the phase
    # Phase: round-2:peer-adjudication -> round-2:round-summary
    And the instructor advances the phase
    # Phase: round-2:round-summary -> posttest
    And the instructor advances the phase
    Then the session phase should be "posttest"
    # Phase: posttest -> feedback-survey
    When the instructor advances the phase
    Then the session phase should be "feedback-survey"
    # Phase: feedback-survey -> completed
    When the instructor advances the phase
    Then the session phase should be "completed"

  @error-handling @validation
  Scenario: Chain submission before chain-mapping phase fails
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And the instructor advances the phase
    Then the session phase should be "trial-orientation"
    When participant "Alice" submits a concept chain for round 1
    Then the response status should be 409
    And the response error code should be "PHASE_CLOSED_FOR_SUBMISSIONS"

  @session-state
  Scenario: Solo participant can retrieve session state
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And participant "Alice" retrieves the session state
    Then the response status should be 200
    And the session phase should be "pretest"
    And the session should have 1 participant

  @error-handling @join
  Scenario: Nobody else can join a solo session by its room code
    When the instructor creates a solo session with pack "diabe-teach" as "Alice"
    And participant "Eve" joins using the room code
    Then the response status should be 409
    And the response error code should be "SOLO_SESSION_NOT_JOINABLE"
    When the instructor retrieves the session state
    Then the participant count should be 1
    And the session state should list participant "Alice" who has not left
