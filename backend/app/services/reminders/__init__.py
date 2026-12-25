"""Reminders of every section: one set of rules, one place to switch them off.

A section only declares its kinds (`kinds.py`) with functions that tell facts: when
something was last done, how much is waiting, which records have a date. Everything else,
when a reminder shows, "later", "not this time", the settings, is here and the same for
all. Nothing is computed in advance: the open reminders follow from the facts on every
request, so they never drift from them and need no scheduled job.
"""
