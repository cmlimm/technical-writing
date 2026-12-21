---
layout: post
category: standalone article
custom_js: [toc]
---

This is an internal article written for a game development company.

Game engine developers have noticed that game systems' programmers (physics, pathfinding, etc.)
often use the strictest available barriers or don't use them at all.
This led to rising numbers of preventable bugs and reduced performance.

To fix this, we wrote an article that helps game systems' programmers
get familiar with memory ordering and different types of memory barriers.

> This was published on an internal Doxygen instance, so we have also used snippets
> from the actual engine tests as some of the examples. They are not shown here.
>
> I have removed most of the NDA-susceptible specifics that can be useful to wrongdoers.
> Hopefully, you can still gauge my skills from this modified version :D

Another small caveat is that 99% of the target audience has English as a second language,
so we kept the language simpler.

# Memory ordering

*Execution order* of memory interactions may differ from the *written order*:

```cpp
// written order
int a = 10;
int b = 20;

// execution order
int b = 20;
int a = 10;
```

The order of these interactions can be affected by the compiler (at compile time) and by the processor (at run time). The changes are introduced to improve code performance. Compiler developers and CPU vendors make sure the changes do not affect the behavior of single-threaded programs.
However, these changes might affect multi-threaded programs if threads share access to variables:

```cpp
// all threads have access to these variables
int value;
bool isChanged = false;
 
void updateValue(int x)
{
    value = x;
    isChanged = true;
}
```

Let's assume that the compiler has reordered operations: the store to `isChanged` will be executed before the store to `value`. In this case the following might happen:

1. Thread 1 raises the `isChanged` flag.
2. Thread 2 sees that `isChanged == true` and uses `value` in some way, assuming it has been updated, even though it hasn't.

To prevent this and other types of reordering, memory barriers were implemented.

# Memory barriers

Memory barriers create "walls" in programs, preventing the compiler/processor from reordering operations. Different types of barriers prevent different types of reorderings:

![Commonly used memory barriers]({{ site.baseurl }}/assets/imgs/memory-order.png){: class="barriers"}

Most memory barriers are used in combination with `Atomic` variables and operations:

```cpp
Atomic<int> x = 0;

x.Store(42, MemoryOrder::Relaxed);
```

`FullMemoryBarrier()` is used as is:

```cpp
// some code
FullMemoryBarrier();
// some other code
```

## MemoryOrder::Relaxed

`MemoryOrder::Relaxed` is the simplest compiler memory barrier, an analogue of C++ `std::memory_order_relaxed`. Its only purpose is to guarantee operation atomicity, which means that the operation will be performed completely by one thread without interruptions.

All operations that do not directly depend on the result of the operation with a barrier can be reordered by the compiler in any way.

`MemoryOrder::Relaxed` has the least performance overhead but lacks strict ordering.

**Usage example**:

Typical use for `MemoryOrder::Relaxed` is incrementing counters, since this only requires atomicity, but not ordering or synchronization (there is only one independent counter).

```
@snippet tests/atomic_tests.cpp Relaxed example
```

## MemoryOrder::Acquire & MemoryOrder::Release

The `MemoryOrder::Release` and `MemoryOrder::Acquire` memory barriers have different roles, but should be used together to safely update variables. Both memory barriers must be enforced on operations on the same atomic variable.

### MemoryOrder::Acquire

`MemoryOrder::Acquire` is used with **load operations** to enforce a one-way barrier at the compiler level, preventing the execution of operations that come *after* the load from happening *before* the load. `MemoryOrder::Acquire` is an analogue of C++ `std::memory_order_acquire`.

```cpp
// memory operations that are written before `x.Load()`
// may be reordered to be executed after `x.Load()`
x.Load(MemoryOrder::Acquire);
// all memory operations that are written after `x.Load()`
// are guaranteed to be executed after `x.Load()`
```

See usage example in the `MemoryOrder::Release` section.

### MemoryOrder::Release

`MemoryOrder::Release` is used with **store operations** to enforce a one-way barrier at the compiler level, preventing the execution of operations that come *before* the store from happening *after* the store. `MemoryOrder::Release` is an analogue of C++ `std::memory_order_release`.

```cpp
// memory operations that are written before `x.Store()`
// are guaranteed to be executed before `x.Store()`
x.Store(42, MemoryOrder::Release);
// memory operations that are written after `x.Store()`
// may be reordered to be executed before `x.Store()`
```

**Usage example**:

```
@snippet tests/atomic_tests.cpp Acquire and Release example setup
```

```
@snippet tests/atomic_tests.cpp Acquire and Release example execution
```

## MemoryOrder::Consume

`MemoryOrder::Consume` is used with **load operations** to ensure ordering with respect to dependent data. On most of the [COMPANY]'s target platforms (x86/x64-based) it is essentially the same as `MemoryOrder::Acquire`.

When writing for x86/x64-based platforms, using `MemoryOrder::Acquire` is preferred.

`MemoryOrder::Consume` is an analogue of C++ `std::memory_order_consume`.

## MemoryOrder::AcqRel

`MemoryOrder::AcqRel` is used with combined **load-store operations** (read-modify-write) to enforce a two-way barrier at the compiler level. No operations can be reordered either from after the load to before the load, or from before the store to after the store. `MemoryOrder::AcqRel` is an analogue of C++ `std::memory_order_acq_rel`.

```cpp
// all memory operations that are written before `x.Add()`
// are guaranteed to be executed before `x.Add()`
x.Add(1, MemoryOrder::AcqRel);
// all memory operations that are written after `x.Add()`
// are guaranteed to be executed after `x.Add()`
```

**Usage example**:

```
@snippet tests/atomic_tests.cpp Acquire-Release example
```

## MemoryOrder::SeqCst

`MemoryOrder::SeqCst` (sequential consistency) is a compiler memory barrier that can be used with **any** type of operation: 

- A load operation with this memory order is performed with an acquire barrier. 
- A store is performed with a release barrier.
- A read-modify-write is performed both with an acquire and a release barrier. 

Additionally, a single total order exists in which all threads observe all modifications in the same order. `MemoryOrder::SeqCst` is an analogue of C++ `std::memory_order_seq_cst`.

In simpler terms, `MemoryOrder::SeqCst` is a stricter version of `MemoryOrder::AcqRel` that can be used with any type of operations (not just RMW-operations).

Due to its strictness, sequential consistency barrier can become a performance bottleneck.

**Note**: When used with load or store operations, `MemoryOrder::SeqCst` also functions as a processor barrier.

**Usage example**:

Load-load order can be enforced by an acquire barrier, store-store — by a release barrier, and load-store order can be enforced by their combination. A store-load order, however, cannot be enforced by these barriers:

![Barrier hierarchy]({{ site.baseurl }}/assets/imgs/store-load.png){: width="560" class="hierarchy"}

Sequential consistency barrier is used for such cases:

```
@snippet tests/atomic_tests.cpp Sequential consistency example
```

## FullMemoryBarrier()

`FullMemoryBarrier()` is a two-way **compiler and processor** barrier. This barrier is not related to atomic operations and is used independently.

It can be used instead of `MemoryOrder::SeqCst` in the example above:

```cpp
x.Store(42, MemoryOrder::Relaxed);
FullMemoryBarrier();
r1 = y.Load(MemoryOrder::Relaxed);
```

**Note**: `FullMemoryBarrier()` is called internally when using `MemoryOrder::SeqCst` with load or store operations.

# Specifics of x86/x64 architectures

As most of the [COMPANY]'s target platforms are x86/x64-based, it's important to consider specifics of these architectures:

- All store operations are performed with a release barrier, while all load operations are performed with an acquire barrier.
- A processor can only perform store-load reorders.
- A compiler can perform any type of reorders: load-load, load-store, store-store or store-load.
- To prevent compiler optimizations, use [`volatile`](https://en.cppreference.com/w/cpp/language/cv), since a `volatile` access cannot be optimized out or reordered relative to other `volatile` accesses within a single thread. This relies on how the compilers used for x86/x64 platforms treat `volatile` (for example, MSVC by default): standard C++ does not make `volatile` accesses atomic or ordered between threads.
- `MemoryOrder::Consume` is the same as `MemoryOrder::Acquire`.
- `MemoryOrder::Acquire` and `MemoryOrder::Release` **do not** significantly impact performance — these barriers only act as compiler instructions. 
- On the other hand, `FullMemoryBarrier()` and, consequently, `MemoryOrder::SeqCst` force the processor to synchronize the cache between cores, which **does** significantly impact performance.
- `compare_and_swap` operation is always strong (no `compare_and_swap_weak` operation).

# Related resources

- [Preshing on Programming: Memory Ordering at Compile Time](https://preshing.com/20120625/memory-ordering-at-compile-time/)
- [Preshing on Programming: Memory Reordering Caught in the Act](https://preshing.com/20120515/memory-reordering-caught-in-the-act/)
- [CppCon 2017: Fedor Pikus "C++ atomics, from basic to advanced. What do they really do?"](https://www.youtube.com/watch?v=ZQFzMfHIxng)
- [C++ reference: Memory order](https://en.cppreference.com/w/cpp/atomic/memory_order)
