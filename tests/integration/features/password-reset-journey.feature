@integration @password-reset
Feature: Forgotten password reset
  As a teacher who forgot my password
  I want a code emailed to me that lets me choose a new password
  So that I can get back into my Instructor Account without losing my packs

  # password-reset 01: under netlify dev the code lands in .netlify/dev-outbox.jsonl (always 88888888).
  @smoke
  Scenario: A teacher resets a forgotten password with the emailed code and signs in with the new one
    Given a teacher with a new email address
    When the teacher creates an account with the password "correct horse battery"
    And the teacher asks to reset their password
    Then the response status should be 202
    And the reset response should say a reset was requested
    And a password reset code should have been emailed to the teacher
    When the teacher enters the emailed reset code with the new password "a brand new password"
    Then the response status should be 200
    And the response should contain an Account Token for the teacher's email
    And the teacher should have been emailed that their password was changed
    When the teacher signs in with the password "a brand new password"
    Then the response status should be 200
    When the teacher signs in with the password "correct horse battery"
    Then the response status should be 401
    And the response error code should be "INVALID_CREDENTIALS"
    When the teacher enters the emailed reset code with the new password "yet another password"
    Then the response status should be 404
    And the response error code should be "RESET_NOT_FOUND"

  Scenario: Asking for an email with no account answers the same and sends nothing
    When someone asks to reset the password of "nobody-has-this-email@example.edu"
    Then the response status should be 202
    And the reset response should say a reset was requested
    And nothing should have been emailed to "nobody-has-this-email@example.edu"

  Scenario: A wrong code says how many tries are left, a short new password uses no try, and the old password still works
    Given a teacher with a new email address
    When the teacher creates an account with the password "correct horse battery"
    And the teacher asks to reset their password
    When the teacher enters the reset code "AAAA-AAAA" with the new password "a brand new password"
    Then the response status should be 400
    And the response error code should be "RESET_CODE_WRONG"
    And the error should say 4 tries are left
    When the teacher enters the emailed reset code with the new password "short"
    Then the response status should be 400
    And the response error code should be "INVALID_REQUEST_BODY"
    When the teacher enters the reset code "BBBB-BBBB" with the new password "a brand new password"
    Then the error should say 3 tries are left
    When the teacher signs in with the password "correct horse battery"
    Then the response status should be 200

  Scenario: A reset lifts the lock from five wrong passwords
    Given a teacher with a new email address
    When the teacher creates an account with the password "correct horse battery"
    And the teacher signs in with the password "wrong password 1"
    And the teacher signs in with the password "wrong password 2"
    And the teacher signs in with the password "wrong password 3"
    And the teacher signs in with the password "wrong password 4"
    And the teacher signs in with the password "wrong password 5"
    Then the response status should be 423
    When the teacher asks to reset their password
    And the teacher enters the emailed reset code with the new password "a brand new password"
    Then the response status should be 200
    When the teacher signs in with the password "a brand new password"
    Then the response status should be 200
