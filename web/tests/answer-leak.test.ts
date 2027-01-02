import test from "node:test";
import assert from "node:assert/strict";
import {
  correctOptionMuchLonger,
  optionsLeakPatronymic,
  sanitizeChoiceOptions,
  stripPatronymic,
} from "../src/lib/answer-leak";

test("patronymic leak is detected and stripped", () => {
  const prompt = "Сын петербургского писателя Доната Мечика стал известным прозаиком. Кто он?";
  const options = [
    "Сергей Донатович Довлатов",
    "Иосиф Александрович Бродский",
    "Давид Самойлович Самойлов",
    "Борис Леонидович Пастернак",
  ];
  assert.equal(optionsLeakPatronymic(prompt, options), true);
  assert.deepEqual(sanitizeChoiceOptions(prompt, options), [
    "Сергей Довлатов",
    "Иосиф Бродский",
    "Давид Самойлов",
    "Борис Пастернак",
  ]);
});

test("stripPatronymic keeps two-part names", () => {
  assert.equal(stripPatronymic("Голда Меир"), "Голда Меир");
});

test("length leak flags a much longer correct option", () => {
  assert.equal(
    correctOptionMuchLonger(
      ["Короткий", "Тоже короткий", "Ещё вариант", "Теодор Герцль на балконе отеля «Три короля» в Базеле"],
      3
    ),
    true
  );
});
