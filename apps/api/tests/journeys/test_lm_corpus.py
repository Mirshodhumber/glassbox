from glassbox_api.journeys.language_model.corpus import load_stories


def test_sample_has_8000_stories_split_one_in_twenty() -> None:
    s = load_stories()
    assert len(s.train) + len(s.validation) == 8000
    assert len(s.validation) == 400


def test_split_is_by_story_and_stable() -> None:
    s = load_stories()
    assert not set(s.train) & set(s.validation)
    load_stories.cache_clear()
    assert s.validation[0] == load_stories().validation[0]


def test_stories_are_clean_text() -> None:
    s = load_stories()
    assert all(story.strip() == story and story for story in s.train[:100])
    assert all("<|endoftext|>" not in story for story in s.train)
    assert all(story.isascii() for story in s.train)
